// The calls our contract understands, as operations ready to put in a transaction.
import { Address, Contract, nativeToScVal } from '@stellar/stellar-sdk';

/** How long the token permission lasts, in ledgers. One ledger is about 5 seconds, so about 170 days. */
const PERMISSION_LEDGERS = 3_000_000;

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
