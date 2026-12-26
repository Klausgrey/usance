// Approving: the payer signs `schedule` once. The hash is saved before anything is sent.
import { Problem } from '../problem.js';
import { contractFor } from '../stellar/contracts.js';
import { refusalFrom } from '../stellar/errors.js';
import { Refused, hashOf, lookUp, prepare, server, submit, validUntil } from '../stellar/network.js';
import { scheduleOperation } from '../stellar/usance.js';
import { clearSchedule, findPayment, markApproved, markScheduleSent, saveSchedule } from './store.js';

/** Builds the transaction for the payer to sign, and remembers its hash. */
export async function buildApproval(row, { seconds }) {
  const { sequence } = await server.getLatestLedger();
  const operation = scheduleOperation(contractFor(row.asset).id, row.payer_address, [{
    id: row.contract_payment_id,
    payee: row.payee_address,
    amount: BigInt(row.amount),
    dueAt: row.due_at,
    expiresAt: row.expires_at,
  }], sequence);
  let transaction;
  try {
    transaction = await prepare(row.payer_address, operation, { seconds });
  } catch (error) {
    if (error instanceof Refused) throw new Problem(refusalFrom(error.simulation) ?? 'server', { status: 409 });
    throw error;
  }
  if (!await saveSchedule(row.id, hashOf(transaction), validUntil(transaction))) throw new Problem('unknown_result', { status: 409 });
  return transaction;
}

/** Sends the signed transaction. The payment is approved only after the network says SUCCESS. */
export async function sendApproval(row, signed) {
  const hash = hashOf(signed);
  if (!await markScheduleSent(row.id, hash)) throw new Problem('unknown_result', { status: 409 });
  let status = 'NOT_FOUND';
  try {
    ({ status } = await submit(signed));
  } catch (error) {
    console.error(`Approval ${hash}: ${error.message}`); // it may still have arrived, so look it up later
  }
  await settleApproval(row.id, hash, status);
  if (status === 'NOT_FOUND') throw new Problem('unknown_result', { status: 409 });
  if (status !== 'SUCCESS') throw new Problem('server', { status: 502 });
  return findPayment(row.id);
}

async function settleApproval(id, hash, status) {
  if (status === 'SUCCESS') await markApproved(id, hash);
  if (['FAILED', 'REFUSED', 'EXPIRED'].includes(status)) await clearSchedule(id, hash);
}

/** Finishes an approval whose result we never saw, for example because of a restart. */
export async function recoverApproval(row) {
  const { status } = await lookUp(row.schedule_hash, row.schedule_valid_until);
  await settleApproval(row.id, row.schedule_hash, status);
}
