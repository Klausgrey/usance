// All payment SQL. Each change names the status it expects, so two callers can never both win.
import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { fromUnits } from '../money.js';

const one = async (sql, values) => (await pool.query(sql, values)).rows[0] ?? null;
const many = async (sql, values) => (await pool.query(sql, values)).rows;

/** Answers null if this version of the event was already read. */
export async function insertPayment(payment) {
  return one(
    `INSERT INTO payments (id, source, contract_payment_id, asset, payer_address, payee_name, payee_address, amount, due_at, expires_at, user_id, event_id, event_version, showcase, note)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     ON CONFLICT (user_id, event_id, event_version) DO NOTHING RETURNING *`,
    [payment.id ?? randomUUID(), payment.source, payment.contractPaymentId, payment.asset, payment.payerAddress ?? null,
      payment.payeeName, payment.payeeAddress, payment.amount.toString(), payment.dueAt, payment.expiresAt, payment.userId ?? null, payment.eventId ?? null, payment.eventVersion ?? null, payment.showcase ?? null, payment.note ?? null],
  );
}

export const findPayment = (id) => one('SELECT * FROM payments WHERE id = $1', [id]);
export const findOwnPayment = (userId, id) => one('SELECT * FROM payments WHERE id = $1 AND user_id = $2', [id, userId]);

export const paymentsBetween = (userId, from, to) => many(
  'SELECT * FROM payments WHERE user_id = $1 AND due_at >= $2 AND due_at < $3 ORDER BY due_at',
  [userId, from, to],
);

/** Our demo wallet's own payments on the demo calendar. No user's payment is ever among them. */
export const showcaseOf = (payer, asset, { from = '-infinity', to = 'infinity' } = {}) => many(
  `SELECT * FROM payments WHERE source = 'demo' AND showcase IS NOT NULL AND payer_address = $1 AND asset = $2
     AND due_at >= $3 AND due_at < $4 ORDER BY due_at`,
  [payer, asset, from, to],
);

/** The demo's payment is due a few seconds after its approval, so its time is set when the visitor approves. */
export const setDue = (id, dueAt, expiresAt) => one(
  `UPDATE payments SET due_at = $2, expires_at = $3, updated_at = now() WHERE id = $1 AND status = 'planned' AND schedule_sent_at IS NULL RETURNING *`,
  [id, dueAt, expiresAt],
);

const TRIES = { early: 'early_hash', again: 'again_hash' };
export const saveTry = (id, kind, hash) => one(`UPDATE payments SET ${TRIES[kind]} = $2 WHERE id = $1 RETURNING *`, [id, hash]);

/** Units already approved or paid in the week around `date`, Monday to Sunday in the user's time zone. */
export async function usedInWeek(user, date, exceptId = null) {
  const { units } = await one(
    `SELECT coalesce(sum(amount), 0) AS units FROM payments
     WHERE user_id = $1 AND id IS DISTINCT FROM $4
       AND date_trunc('week', due_at AT TIME ZONE $2) = date_trunc('week', $3::timestamptz AT TIME ZONE $2)
       AND (status IN ('approved', 'sending', 'paid') OR (status = 'planned' AND schedule_sent_at IS NOT NULL))`,
    [user.id, user.time_zone, date, exceptId],
  );
  return BigInt(units);
}

/** Units this wallet has approved that haven't gone out yet, in any week. `userId` is null for the demo wallet. */
export async function promisedFrom(userId, address, asset) {
  const { units } = await one(
    `SELECT coalesce(sum(amount), 0) AS units FROM payments
     WHERE user_id IS NOT DISTINCT FROM $1 AND payer_address = $2 AND asset = $3 AND status IN ('approved', 'sending')`,
    [userId, address, asset],
  );
  return BigInt(units);
}

/** Units that visitors to the demo have approved for later than the next minute. */
export async function promisedLater(payer, asset) {
  const { units } = await one(
    `SELECT coalesce(sum(amount), 0) AS units FROM payments
     WHERE source = 'demo' AND showcase IS NULL AND payer_address = $1 AND asset = $2 AND status = 'approved' AND due_at > now() + interval '1 minute'`,
    [payer, asset],
  );
  return BigInt(units);
}

// Approving and cancelling. The payer signs both, so both keep a hash, an end time and a sent time.

const SIGNED = {
  approve: { columns: 'schedule', from: 'planned', to: 'approved' },
  cancel: { columns: 'cancel', from: 'approved', to: 'cancelled' },
};

/** Remembers the transaction we built. Refuses if another one was already sent. */
export function saveSigned(action, id, hash, until) {
  const { columns, from } = SIGNED[action];
  return one(
    `UPDATE payments SET ${columns}_hash = $2, ${columns}_valid_until = $3, updated_at = now()
     WHERE id = $1 AND status = '${from}' AND ${columns}_sent_at IS NULL RETURNING *`,
    [id, hash, until],
  );
}

/** Only one caller can move a transaction from built to sent. */
export function markSignedSent(action, id, hash) {
  const { columns, from } = SIGNED[action];
  return one(
    `UPDATE payments SET ${columns}_sent_at = now(), updated_at = now()
     WHERE id = $1 AND ${columns}_hash = $2 AND status = '${from}' AND ${columns}_sent_at IS NULL RETURNING *`,
    [id, hash],
  );
}

export function finishSigned(action, id, hash) {
  const { columns, from, to } = SIGNED[action];
  return one(
    `UPDATE payments SET status = '${to}', updated_at = now()
     WHERE id = $1 AND ${columns}_hash = $2 AND status = '${from}' RETURNING *`,
    [id, hash],
  );
}

/** It never happened, so the person can press the button again. */
export function clearSigned(action, id, hash) {
  const { columns, from } = SIGNED[action];
  return one(
    `UPDATE payments SET ${columns}_hash = NULL, ${columns}_valid_until = NULL, ${columns}_sent_at = NULL, updated_at = now()
     WHERE id = $1 AND ${columns}_hash = $2 AND status = '${from}' RETURNING *`,
    [id, hash],
  );
}

/** Sent, but we don't know the result yet. */
export function sentSigned(action) {
  const { columns, from } = SIGNED[action];
  return many(`SELECT * FROM payments WHERE status = '${from}' AND ${columns}_sent_at IS NOT NULL ORDER BY ${columns}_sent_at`);
}

/** The wallet that will pay. Fixed once an approval has been sent. */
export const setPayer = (id, address) => one(
  `UPDATE payments SET payer_address = $2, updated_at = now()
   WHERE id = $1 AND status = 'planned' AND schedule_sent_at IS NULL RETURNING *`,
  [id, address],
);

// Paying

/**
 * When the loop next has something to do: now if a result is still open, otherwise the
 * next due time or the end of the next unapproved payment's window. Null if nothing is waiting.
 */
export async function nextWorkAt() {
  const { at } = await one(
    `SELECT min(CASE
       WHEN status = 'sending' THEN now()
       WHEN status = 'planned' AND schedule_sent_at IS NOT NULL THEN now()
       WHEN status = 'approved' AND cancel_sent_at IS NOT NULL THEN now()
       WHEN status = 'approved' THEN greatest(due_at + interval '2 seconds', retry_at)
       ELSE expires_at END) AS at
     FROM payments WHERE status IN ('sending', 'planned') OR (status = 'approved' AND (NOT changed OR cancel_sent_at IS NOT NULL))`,
  );
  return at;
}

/**
 * Takes one payment that is due. A few seconds' grace lets the network clock pass the due time.
 * A payment whose cancel is on its way waits until we know how that ended.
 */
export const claimDue = () => one(
  `UPDATE payments SET status = 'sending', updated_at = now()
   WHERE id = (
     SELECT id FROM payments
     WHERE status = 'approved' AND NOT changed AND cancel_sent_at IS NULL AND due_at <= now() - interval '2 seconds'
       AND (retry_at IS NULL OR retry_at <= now())
     ORDER BY due_at LIMIT 1 FOR UPDATE SKIP LOCKED
   ) RETURNING *`,
);

export const sendingPayments = () => many(`SELECT * FROM payments WHERE status = 'sending' ORDER BY due_at`);

export const saveExecute = (id, hash, until) => one(
  `UPDATE payments SET execute_hash = $2, execute_valid_until = $3, unsure = false, updated_at = now()
   WHERE id = $1 AND status = 'sending' RETURNING *`,
  [id, hash, until],
);

export const markUnsure = (id) => one(
  `UPDATE payments SET unsure = true, updated_at = now() WHERE id = $1 AND status = 'sending' RETURNING *`,
  [id],
);

export const markPaid = (id, paidAt) => one(
  `UPDATE payments SET status = 'paid', paid_at = $2, unsure = false, reason = NULL, updated_at = now()
   WHERE id = $1 AND status = 'sending' RETURNING *`,
  [id, paidAt],
);

export const markNotPaid = (id, reason) => one(
  `UPDATE payments SET status = 'not_paid', reason = $2, unsure = false, updated_at = now()
   WHERE id = $1 AND status = 'sending' RETURNING *`,
  [id, reason],
);

/** Puts a payment back in line. Only for payments we know did not go out. */
export const release = (id, seconds) => one(
  `UPDATE payments SET status = 'approved', execute_hash = NULL, execute_valid_until = NULL, unsure = false,
     retry_at = now() + make_interval(secs => $2), updated_at = now()
   WHERE id = $1 AND status = 'sending' RETURNING *`,
  [id, seconds],
);

/** Claimed, but its event was edited or deleted. Nothing was sent. */
export const holdChanged = (id) => one(
  `UPDATE payments SET status = 'approved', changed = true, updated_at = now()
   WHERE id = $1 AND status = 'sending' AND execute_hash IS NULL RETURNING *`,
  [id],
);

/** Planned payments whose window closed without an approval. */
export const markMissed = () => many(
  `UPDATE payments SET status = 'missed', reason = '{"code":"not_approved"}', updated_at = now()
   WHERE status = 'planned' AND schedule_sent_at IS NULL AND expires_at < now() RETURNING id`,
);

/** What the page sees. docs/api.md describes it. */
export const toPublic = (row) => ({
  id: row.id,
  source: row.source,
  name: row.payee_name,
  address: row.payee_address,
  amount: fromUnits(row.amount),
  asset: row.asset,
  note: row.note,
  dueAt: row.due_at,
  expiresAt: row.expires_at,
  status: row.status,
  changed: row.changed,
  unsure: row.unsure,
  reason: row.reason,
  paidAt: row.paid_at,
  hash: row.status === 'paid' ? row.execute_hash : null,
});
