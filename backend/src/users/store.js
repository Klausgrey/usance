// The user's own settings: wallet address, weekly limit and saved people.
import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { fromUnits, toUnits } from '../money.js';
import { Problem } from '../problem.js';
import { StrKey } from '../stellar/sdk.js';

const UNIQUE_VIOLATION = '23505';

function cleanAddress(address) {
  if (typeof address !== 'string' || !StrKey.isValidEd25519PublicKey(address)) throw new Problem('bad_address');
  return address;
}

export function cleanName(name) {
  const clean = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!clean || clean.length > 40) throw new Problem('bad_name');
  return clean;
}

/** What the page sees. docs/api.md describes it. */
export async function describe(userId) {
  const [{ rows: [user] }, { rows: people }] = await Promise.all([
    pool.query(
      `SELECT *,
         (SELECT count(*)::int FROM payments WHERE user_id = $1 AND payer_address = users.wallet AND status IN ('approved', 'sending') AND NOT changed) AS wallet_approved
       FROM users WHERE id = $1`,
      [userId],
    ),
    pool.query(
      `SELECT id, name, address,
         (SELECT count(*)::int FROM payments WHERE user_id = $1 AND lower(payee_name) = lower(people.name) AND status = 'planned') AS planned,
         (SELECT count(*)::int FROM payments WHERE user_id = $1 AND lower(payee_name) = lower(people.name) AND status IN ('approved', 'sending') AND NOT changed) AS approved
       FROM people WHERE user_id = $1 ORDER BY created_at`,
      [userId],
    ),
  ]);
  return {
    email: user.email,
    google: user.google_token ? 'ok' : 'reconnect',
    wallet: user.wallet,
    walletApproved: user.wallet_approved,
    weeklyLimit: user.weekly_limit && fromUnits(user.weekly_limit),
    people,
  };
}

export const listPeople = async (userId) => (await pool.query('SELECT id, name, address FROM people WHERE user_id = $1', [userId])).rows;

export async function hasGoogleToken(googleId) {
  const { rows } = await pool.query('SELECT 1 FROM users WHERE google_id = $1 AND google_token IS NOT NULL', [googleId]);
  return rows.length > 0;
}

/** Adds the person on their first sign in, and keeps their email and time zone fresh after that. */
export async function saveGoogleUser({ googleId, email, timeZone, refreshToken }, tokenBox) {
  const { rows: [user] } = await pool.query(
    `INSERT INTO users (id, google_id, email, time_zone) VALUES ($1, $2, $3, $4)
     ON CONFLICT (google_id) DO UPDATE SET email = $3, time_zone = $4 RETURNING *`,
    [randomUUID(), googleId, email, timeZone],
  );
  if (refreshToken) await pool.query('UPDATE users SET google_token = $2 WHERE id = $1', [user.id, tokenBox.seal(refreshToken, user.id)]);
  return user;
}

export async function saveWallet(userId, address) {
  await pool.query('UPDATE users SET wallet = $2 WHERE id = $1', [userId, cleanAddress(address)]);
}

/** Payments they already approved keep their own payer address, so those still go out. */
export async function removeWallet(userId) {
  await pool.query('UPDATE users SET wallet = NULL WHERE id = $1', [userId]);
}

export async function saveLimit(userId, amount) {
  let units;
  try {
    units = toUnits(amount);
  } catch {
    throw new Problem('bad_amount');
  }
  if (units <= 0n || units > 2n ** 63n - 1n) throw new Problem('bad_amount');
  await pool.query('UPDATE users SET weekly_limit = $2 WHERE id = $1', [userId, units.toString()]);
}

export async function addPerson(userId, { name, address }) {
  const clean = cleanName(name);
  try {
    await pool.query('INSERT INTO people (id, user_id, name, address) VALUES ($1, $2, $3, $4)', [randomUUID(), userId, clean, cleanAddress(address)]);
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION) throw new Problem('duplicate_name', { status: 409 });
    throw error;
  }
}

export async function removePerson(userId, id) {
  await pool.query('DELETE FROM people WHERE id = $1 AND user_id = $2', [id, userId]);
}
