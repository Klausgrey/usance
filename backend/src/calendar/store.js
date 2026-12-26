// SQL for payments written in a calendar. As in payments/store.js, each change names the status it expects.
import { pool } from '../db.js';

const one = async (sql, values) => (await pool.query(sql, values)).rows[0] ?? null;
const many = async (sql, values) => (await pool.query(sql, values)).rows;

export const findUser = (id) => one('SELECT * FROM users WHERE id = $1', [id]);

/** The newest version of every payment written in this user's calendar. */
export const latestVersions = (userId) => many(
  `SELECT DISTINCT ON (event_id) * FROM payments WHERE user_id = $1 AND event_id IS NOT NULL ORDER BY event_id, event_version DESC`,
  [userId],
);

export const latestVersion = (userId, eventId) => one(
  'SELECT * FROM payments WHERE user_id = $1 AND event_id = $2 ORDER BY event_version DESC LIMIT 1',
  [userId, eventId],
);

/** The event was edited before anyone approved it. A transaction built for the old details is forgotten. */
export const rewrite = (id, { name, address, amount, dueAt, expiresAt }) => one(
  `UPDATE payments SET payee_name = $2, payee_address = $3, amount = $4, due_at = $5, expires_at = $6,
     schedule_hash = NULL, schedule_valid_until = NULL, updated_at = now()
   WHERE id = $1 AND status = 'planned' AND schedule_sent_at IS NULL RETURNING *`,
  [id, name, address, amount.toString(), dueAt, expiresAt],
);

/** Only our record of what it's for. The payment and its approval stay as they are. */
export const saveNote = (id, note) => pool.query('UPDATE payments SET note = $2 WHERE id = $1', [id, note]);

export const removePlanned = (id) => one(`DELETE FROM payments WHERE id = $1 AND status = 'planned' AND schedule_sent_at IS NULL RETURNING id`, [id]);

/**
 * What a person may take off their calendar: nothing approved, already cancelled, or refused with its two hours over.
 * A paid one stays as a record, and an approved one has to be cancelled first.
 */
const REMOVABLE = `(status IN ('missed', 'cancelled') OR (status = 'planned' AND schedule_sent_at IS NULL) OR (status = 'not_paid' AND expires_at < now()))`;
export const isRemovable = async (id) => Boolean(await one(`SELECT 1 FROM payments WHERE id = $1 AND ${REMOVABLE}`, [id]));
export const removePayment = (id) => one(`DELETE FROM payments WHERE id = $1 AND ${REMOVABLE} RETURNING id`, [id]);

/** Approved, then edited or deleted. The payment loop leaves it alone from now on. */
export const markChanged = (id) => one(
  `UPDATE payments SET changed = true, updated_at = now() WHERE id = $1 AND status = 'approved' RETURNING *`,
  [id],
);

export const saveRejected = (userId, rejected) => pool.query(
  'UPDATE users SET rejected = $2 WHERE id = $1 AND rejected IS DISTINCT FROM $2::jsonb',
  [userId, JSON.stringify(rejected)],
);

export async function rejectedBetween(userId, from, to) {
  const { rejected } = await findUser(userId);
  return rejected.filter(({ startsAt }) => new Date(startsAt) >= from && new Date(startsAt) < to);
}

/** Paid, but the event doesn't say so yet. After a week we stop trying. */
export const unmarkedPaid = (userId) => many(
  `SELECT * FROM payments WHERE user_id = $1 AND status = 'paid' AND event_id IS NOT NULL
     AND event_marked_at IS NULL AND paid_at > now() - interval '7 days'`,
  [userId],
);

export const saveMarked = (id) => pool.query('UPDATE payments SET event_marked_at = now() WHERE id = $1', [id]);
