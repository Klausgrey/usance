// The calls our contract understands, as operations ready to put in a transaction.
import { createHash } from 'node:crypto';
import { BASE_FEE, Address, Contract, nativeToScVal, scValToNative } from './sdk.js';
import { refusalFrom } from './errors.js';
import { build, patiently, Refused, server, submit } from './network.js';

/** How long the token permission lasts, in ledgers. One ledger is about 5 seconds, so about 170 days. */
const PERMISSION_LEDGERS = 3_000_000;

/** Approvals further ahead than this are refused, because the permission could end first. */
export const FURTHEST_DUE_MS = 150 * 24 * 60 * 60_000;

const bytes = (hex) => nativeToScVal(Buffer.from(hex, 'hex'), { type: 'bytes' });
const unixSeconds = (date) => BigInt(Math.floor(new Date(date).getTime() / 1000));

const ITEM_TYPES = {
  amount: ['symbol', 'i128'],
  expires: ['symbol', 'u64'],
  id: ['symbol', 'bytes'],
  not_before: ['symbol', 'u64'],
  payee: ['symbol', 'address'],
};

/** One payment: { id (hex), payee, amount (BigInt, in units), dueAt, expiresAt }. */
function toItem({ id, payee, amount, dueAt, expiresAt }) {
  return nativeToScVal({
    amount,
    expires: unixSeconds(expiresAt),
    id: Buffer.from(id, 'hex'),
    not_before: unixSeconds(dueAt),
    payee,
  }, { type: ITEM_TYPES });
}

/** Signed by the payer. Records the payments and lets the contract move their total. */
export function scheduleOperation(contractId, payer, payments, latestLedger) {
  return new Contract(contractId).call(
    'schedule',
    new Address(payer).toScVal(),
    nativeToScVal(payments.map(toItem)),
    nativeToScVal(latestLedger + PERMISSION_LEDGERS, { type: 'u32' }),
  );
}

export const executeOperation = (contractId, id) => new Contract(contractId).call('execute', bytes(id));
export const cancelOperation = (contractId, id) => new Contract(contractId).call('cancel', bytes(id));
export const getOperation = (contractId, id) => new Contract(contractId).call('get', bytes(id));

/** The id the contract knows a payment by. A new version of an edited event gets a new id. */
export function contractPaymentId({ userId, source, sourceId, version }) {
  return createHash('sha256').update([userId, source, sourceId, version].join(':')).digest('hex');
}

const read = async (reader, operation) => {
  const question = await build(reader, operation);
  const simulation = await patiently(() => server.simulateTransaction(question));
  if (simulation.error) throw new Refused(simulation);
  return scValToNative(simulation.result.retval);
};

/** How much of a token an address holds, in units. `reader` is any funded account. */
export async function tokenBalance(token, address, reader) {
  return BigInt(await read(reader, new Contract(token).call('balance', new Address(address).toScVal())));
}

/** True while the contract still holds this payment: not paid, not cancelled. */
export async function isPending(contractId, id, reader) {
  return Boolean(await read(reader, getOperation(contractId, id)));
}

/**
 * Asks the contract to pay when it shouldn't, to leave public proof that it refuses. Answers
 * { code, hash, status, at }. A dry run catches a refusal, so normally nothing is sent. Here we send
 * it anyway, borrowing the storage list from `get`, which only reads the record. Paying has to remove
 * the record, so this can never move money, even if it arrives after the due time.
 */
export async function sendRefused(signer, contractId, id) {
  const source = signer.publicKey();
  const [dryRun, look] = await Promise.all([executeOperation, getOperation].map((operation) => build(source, operation(contractId, id))));
  const [answer, read] = await Promise.all([
    patiently(() => server.simulateTransaction(dryRun)),
    patiently(() => server.simulateTransaction(look, { cpuInstructions: 5_000_000 })),
  ]);
  const code = refusalFrom(answer);
  if (!code) return { code: null };
  const fee = (BigInt(read.minResourceFee) + 1_000_000n + BigInt(BASE_FEE)).toString();
  const transaction = await build(source, executeOperation(contractId, id), { sorobanData: read.transactionData.build(), fee });
  transaction.sign(signer);
  const { hash, status, result } = await submit(transaction);
  return { code, hash, status, at: result.createdAt && new Date(Number(result.createdAt) * 1000) };
}
