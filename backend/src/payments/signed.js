// The two things a payer signs: `approve` (the contract's schedule call) and `cancel`.
// Both work the same way: build it, save its hash, get it signed, send exactly that one,
// and change the payment only after the network says SUCCESS.
import { Problem } from '../problem.js';
import { contractFor } from '../stellar/contracts.js';
import { refusalFrom } from '../stellar/errors.js';
import { PASSPHRASE, Refused, hashOf, lookUp, patiently, prepare, server, submit, validUntil } from '../stellar/network.js';
import { Transaction, TransactionBuilder } from '../stellar/sdk.js';
import { cancelOperation, scheduleOperation } from '../stellar/usance.js';
import { clearSigned, findPayment, finishSigned, markSignedSent, saveSigned } from './store.js';

const operations = {
  async approve(row) {
    const { sequence } = await patiently(() => server.getLatestLedger());
    return scheduleOperation(contractFor(row.asset).id, row.payer_address, [{
      id: row.contract_payment_id,
      payee: row.payee_address,
      amount: BigInt(row.amount),
      dueAt: row.due_at,
      expiresAt: row.expires_at,
    }], sequence);
  },
  cancel: (row) => cancelOperation(contractFor(row.asset).id, row.contract_payment_id),
};

const sentAt = { approve: 'schedule_sent_at', cancel: 'cancel_sent_at' };

/** Why a payment refused to move: we are still waiting for an earlier try, or it changed. */
async function blocked(id, action) {
  const row = await findPayment(id);
  return new Problem(row?.[sentAt[action]] ? 'unknown_result' : 'payment_changed', { status: 409 });
}

/** What came back from the wallet, if it is a signed transaction at all. */
export function readSigned(xdr) {
  try {
    const transaction = TransactionBuilder.fromXDR(xdr, PASSPHRASE);
    if (transaction instanceof Transaction && transaction.signatures.length) return transaction;
  } catch { /* not a transaction at all */ }
  throw new Problem('wallet_failed');
}

/** Builds the transaction for the payer to sign, and remembers its hash. */
export async function buildSigned(action, row, { seconds }) {
  let transaction;
  try {
    transaction = await prepare(row.payer_address, await operations[action](row), { seconds });
  } catch (error) {
    if (error instanceof Refused) throw new Problem(refusalFrom(error.simulation) ?? 'server', { status: 409 });
    throw error;
  }
  if (!await saveSigned(action, row.id, hashOf(transaction), validUntil(transaction))) throw await blocked(row.id, action);
  return transaction;
}

/** Sends the signed transaction, but only if it is the very one we built. */
export async function sendSigned(action, row, transaction) {
  const hash = hashOf(transaction);
  if (!await markSignedSent(action, row.id, hash)) throw await blocked(row.id, action);
  let status = 'NOT_FOUND';
  try {
    ({ status } = await submit(transaction));
  } catch (error) {
    console.error(`${action} ${hash}: ${error.message}`); // it may still have arrived, so look it up later
  }
  await settle(action, row.id, hash, status);
  if (status === 'NOT_FOUND') throw new Problem('unknown_result', { status: 409 });
  if (status !== 'SUCCESS') throw new Problem('server', { status: 502 });
  return findPayment(row.id);
}

async function settle(action, id, hash, status) {
  if (status === 'SUCCESS') await finishSigned(action, id, hash);
  if (['FAILED', 'REFUSED', 'EXPIRED'].includes(status)) await clearSigned(action, id, hash);
}

/** Finishes one whose result we never saw, for example because of a restart. */
export async function recoverSigned(action, row) {
  const hash = action === 'approve' ? row.schedule_hash : row.cancel_hash;
  const until = action === 'approve' ? row.schedule_valid_until : row.cancel_valid_until;
  const { status } = await lookUp(hash, until);
  await settle(action, row.id, hash, status);
}
