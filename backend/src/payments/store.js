// All payment SQL. Each change names the status it expects, so two callers can never both win.
import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { fromUnits } from '../money.js';

const one = async (sql, values) => (await pool.query(sql, values)).rows[0] ?? null;
const many = async (sql, values) => (await pool.query(sql, values)).rows;

export async function insertPayment(payment) {
  return one(
    `INSERT INTO payments (id, source, contract_payment_id, asset, payer_address, payee_name, payee_address, amount, due_at, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [payment.id ?? randomUUID(), payment.source, payment.contractPaymentId, payment.asset, payment.payerAddress,
      payment.payeeName, payment.payeeAddress, payment.amount.toString(), payment.dueAt, payment.expiresAt],
  );
}

export const findPayment = (id) => one('SELECT * FROM payments WHERE id = $1', [id]);

// Approving

/** Remembers the transaction we built. Refuses if another approval was already sent. */
export const saveSchedule = (id, hash, until) => one(
  `UPDATE payments SET schedule_hash = $2, schedule_valid_until = $3, updated_at = now()
   WHERE id = $1 AND status = 'planned' AND schedule_sent_at IS NULL RETURNING *`,
  [id, hash, until],
);

/** Only one caller can move a transaction from built to sent. */
export const markScheduleSent = (id, hash) => one(
  `UPDATE payments SET schedule_sent_at = now(), updated_at = now()
   WHERE id = $1 AND schedule_hash = $2 AND status = 'planned' AND schedule_sent_at IS NULL RETURNING *`,
  [id, hash],
);

export const markApproved = (id, hash) => one(
  `UPDATE payments SET status = 'approved', updated_at = now()
   WHERE id = $1 AND schedule_hash = $2 AND status = 'planned' RETURNING *`,
  [id, hash],
);

/** The approval never happened, so the person can press Approve again. */
export const clearSchedule = (id, hash) => one(
  `UPDATE payments SET schedule_hash = NULL, schedule_valid_until = NULL, schedule_sent_at = NULL, updated_at = now()
   WHERE id = $1 AND schedule_hash = $2 AND status = 'planned' RETURNING *`,
  [id, hash],
);

export const sentSchedules = () => many(
  `SELECT * FROM payments WHERE status = 'planned' AND schedule_sent_at IS NOT NULL ORDER BY schedule_sent_at`,
);

// Paying

/**
 * When the loop next has something to do: now if a result is still open, otherwise the
 * next due time or the end of the next unapproved payment's window. Null if nothing is waiting.
 */
export async function nextWorkAt() {
  const { at } = await one(
    `SELECT min(CASE
       WHEN status = 'sending' OR schedule_sent_at IS NOT NULL AND status = 'planned' THEN now()
       WHEN status = 'approved' THEN greatest(due_at + interval '5 seconds', retry_at)
       ELSE expires_at END) AS at
     FROM payments WHERE status IN ('sending', 'planned') OR (status = 'approved' AND NOT changed)`,
  );
  return at;
}

/** Takes one payment that is due. A few seconds' grace lets the network clock pass the due time. */
export const claimDue = () => one(
  `UPDATE payments SET status = 'sending', updated_at = now()
   WHERE id = (
     SELECT id FROM payments
     WHERE status = 'approved' AND NOT changed AND due_at <= now() - interval '5 seconds'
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
  dueAt: row.due_at,
  expiresAt: row.expires_at,
  status: row.status,
  changed: row.changed,
  unsure: row.unsure,
  reason: row.reason,
  paidAt: row.paid_at,
  hash: row.status === 'paid' ? row.execute_hash : null,
});
