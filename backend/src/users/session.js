// Who is signed in. The browser holds a random token in an httpOnly cookie, so page scripts
// can't read it. The database only keeps the token's hash.
import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { pool } from '../db.js';
import { Problem } from '../problem.js';

const COOKIE = 'usance_session';
const LASTS_MS = 30 * 24 * 60 * 60_000;

const digest = (token) => createHash('sha256').update(token).digest('hex');
const tokenFrom = (req) => req.headers.cookie?.match(/(?:^|;\s*)usance_session=([\w-]{43})(?:;|$)/)?.[1];
const options = { httpOnly: true, sameSite: 'lax', secure: config.publicUrl.startsWith('https:'), path: '/' };

export async function startSession(res, userId) {
  const token = randomBytes(32).toString('base64url');
  await pool.query('DELETE FROM sessions WHERE expires_at < now()');
  await pool.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [digest(token), userId, new Date(Date.now() + LASTS_MS)]);
  res.cookie(COOKIE, token, { ...options, maxAge: LASTS_MS });
}

export async function endSession(req, res) {
  const token = tokenFrom(req);
  if (token) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [digest(token)]);
  res.clearCookie(COOKIE, options);
}

/** Middleware: puts the signed in user on `req.user`, or answers 401. */
export async function requireUser(req, res, next) {
  const token = tokenFrom(req);
  const { rows } = token
    ? await pool.query('SELECT users.* FROM sessions JOIN users ON users.id = user_id WHERE token_hash = $1 AND expires_at > now()', [digest(token)])
    : { rows: [] };
  if (!rows[0]) throw new Problem('signed_out', { status: 401 });
  req.user = rows[0];
  next();
}
