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

/** What the page sees. docs/api.md describes it. */
export async function describe(userId) {
  const [{ rows: [user] }, { rows: people }] = await Promise.all([
    pool.query('SELECT * FROM users WHERE id = $1', [userId]),
    pool.query('SELECT id, name, address FROM people WHERE user_id = $1 ORDER BY created_at', [userId]),
  ]);
  return {
    email: user.email,
    google: 'ok',
    wallet: user.wallet,
    weeklyLimit: user.weekly_limit && fromUnits(user.weekly_limit),
    people,
  };
}

export async function saveWallet(userId, address) {
  await pool.query('UPDATE users SET wallet = $2 WHERE id = $1', [userId, cleanAddress(address)]);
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
  const clean = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!clean || clean.length > 40) throw new Problem('bad_name');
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
