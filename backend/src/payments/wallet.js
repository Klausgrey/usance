// A signed in user's payments: the calendar, writing a new one, and approving or cancelling with their own wallet.
// We build a transaction, their wallet signs it in the browser, and we send it.
import { fromUnits, toUnits } from '../money.js';
import { Problem } from '../problem.js';
import { contractFor } from '../stellar/contracts.js';
import { refusalFrom } from '../stellar/errors.js';
import { PASSPHRASE, Refused, accountExists } from '../stellar/network.js';
import { FURTHEST_DUE_MS, tokenBalance } from '../stellar/usance.js';
import { rejectedBetween } from '../calendar/store.js';
import { listPeople } from '../users/store.js';
import { buildSigned, readSigned, sendSigned } from './signed.js';
import { findOwnPayment, paymentsBetween, promisedFrom, setPayer, toPublic, usedInWeek } from './store.js';

const LONGEST_VIEW_MS = 43 * 24 * 60 * 60_000; // six weeks of a month, and an hour for a clock change
const EVENT_AMOUNT = /^\d{1,9}(\.\d{1,7})?$/; // the same as a title in calendar/read.js
const SIGN_SECONDS = 300; // time to read and sign in the wallet

export function createWalletPayments({ reader, sync, onChange }) {
  /** A balance in units, or null if this address can't hold the token yet. */
  async function balanceOf(asset, address) {
    try {
      return await tokenBalance(contractFor(asset).token, address, reader);
    } catch (error) {
      if (error instanceof Refused && refusalFrom(error.simulation) === 'payee_cannot_receive') return null;
      throw error;
    }
  }

  async function find(user, id) {
    const row = await findOwnPayment(user.id, id);
    if (!row) throw new Problem('not_found', { status: 404 });
    return row;
  }

  /** The event may have been edited since the page showed it. */
  async function checkEvent(user, row) {
    if (row.source !== 'calendar') return;
    try {
      await sync.confirm(user, row);
    } finally {
      onChange();
    }
  }

  async function checkLimit(user, row) {
    if (!user.weekly_limit) return;
    const left = BigInt(user.weekly_limit) - await usedInWeek(user, row.due_at, row.id);
    if (BigInt(row.amount) > left) throw new Problem('over_limit', { status: 409, left: fromUnits(left > 0n ? left : 0n) });
  }

  /** Everything that would make the payment fail later, checked while the user can still fix it. */
  async function checkApproval(user, row) {
    if (!user.wallet) throw new Problem('no_wallet', { status: 409 });
    if (row.status === 'missed' || row.expires_at <= Date.now() + SIGN_SECONDS * 1000) throw new Problem('window_closed', { status: 409 });
    if (row.due_at > Date.now() + FURTHEST_DUE_MS) throw new Problem('too_far', { status: 409 });
    await checkLimit(user, row);
    const [exists, payeeBalance, balance] = await Promise.all([
      accountExists(row.payee_address), balanceOf(row.asset, row.payee_address), balanceOf(row.asset, user.wallet),
    ]);
    if (!exists) throw new Problem('payee_missing', { status: 409 });
    if (payeeBalance === null) throw new Problem('payee_cannot_receive', { status: 409 });
    if (balance === null) throw new Problem(await accountExists(user.wallet) ? 'wallet_no_usdc' : 'wallet_empty', { status: 409 });
    if (balance < BigInt(row.amount)) {
      throw new Problem('low_balance', { status: 409, balance: fromUnits(balance), needed: fromUnits(row.amount), asset: row.asset });
    }
  }

  const forWallet = (row, transaction) => ({ xdr: transaction.toXDR(), networkPassphrase: PASSPHRASE, address: row.payer_address });

  async function submit(action, row, signedXdr) {
    try {
      return toPublic(await sendSigned(action, row, readSigned(signedXdr)));
    } finally {
      onChange();
    }
  }

  return {
    async calendar(user, { from: start, to: end }) {
      const [from, to] = [new Date(start), new Date(end)];
      if (typeof start !== 'string' || typeof end !== 'string' || !(to > from) || to - from > LONGEST_VIEW_MS) throw new Problem('bad_request');
      try {
        if (await sync?.refresh(user)) onChange();
      } catch (error) {
        console.error('Calendar read:', error.message); // the page still shows what we know
      }
      const [rows, used, balance, promised, rejected] = await Promise.all([
        paymentsBetween(user.id, from, to),
        usedInWeek(user, new Date()),
        user.wallet ? balanceOf('USDC', user.wallet) : null,
        user.wallet ? promisedFrom(user.id, user.wallet, 'USDC') : null,
        rejectedBetween(user.id, from, to),
      ]);
      const ready = balance === null ? 'no_usdc' : 'ready';
      return {
        payments: rows.map(toPublic),
        rejected,
        wallet: user.wallet && (ready === 'ready' || await accountExists(user.wallet) ? ready : 'empty'),
        balance: user.wallet ? fromUnits(balance ?? 0n) : null,
        promised: user.wallet ? fromUnits(promised) : null,
        limit: { weekly: user.weekly_limit && fromUnits(user.weekly_limit), used: fromUnits(used) },
      };
    },

    /** "New payment": an event in their own calendar. They still approve it with their wallet. */
    async add(user, { personId, amount, dueAt: at }) {
      const person = (await listPeople(user.id)).find((p) => p.id === personId);
      if (!person) throw new Problem('not_found', { status: 404 });
      const units = typeof amount === 'string' && EVENT_AMOUNT.test(amount) ? toUnits(amount) : 0n;
      if (units <= 0n) throw new Problem('bad_amount');
      const dueAt = new Date(at);
      dueAt.setMilliseconds(0); // neither Google nor the contract keeps them
      if (typeof at !== 'string' || Number.isNaN(dueAt.getTime())) throw new Problem('bad_request');
      if (dueAt <= Date.now()) throw new Problem('past');
      if (dueAt > Date.now() + FURTHEST_DUE_MS) throw new Problem('too_far');
      const row = await sync.write(user, person, { title: `Pay ${person.name} ${fromUnits(units)} USDC`, dueAt });
      onChange();
      return toPublic(row);
    },

    async prepareApprove(user, id) {
      const found = await find(user, id);
      if (!['planned', 'missed'].includes(found.status)) throw new Problem('payment_changed', { status: 409 });
      await checkEvent(user, found);
      await checkApproval(user, found);
      const row = await setPayer(id, user.wallet) ?? found;
      return forWallet(row, await buildSigned('approve', row, { seconds: SIGN_SECONDS }));
    },

    async submitApprove(user, id, signedXdr) {
      const row = await find(user, id);
      await checkEvent(user, row);
      await checkLimit(user, row); // others may have been approved while the wallet was open
      return submit('approve', row, signedXdr);
    },

    async prepareCancel(user, id) {
      const row = await find(user, id);
      if (row.status !== 'approved') throw new Problem('payment_changed', { status: 409 });
      return forWallet(row, await buildSigned('cancel', row, { seconds: SIGN_SECONDS }));
    },

    async submitCancel(user, id, signedXdr) {
      return submit('cancel', await find(user, id), signedXdr);
    },
  };
}
