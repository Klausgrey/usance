// The judge demo: a sample payment from our own test wallet, on the real testnet.
// The approval is signed here with the demo key. Real users always sign in their own wallet.
import { createHash, randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { pool } from '../db.js';
import { fromUnits, readAmount, toUnits } from '../money.js';
import { cleanNote } from '../note.js';
import { readDue, readRange } from '../payments/range.js';
import { buildSigned, sendSigned } from '../payments/signed.js';
import { findPayment, insertPayment, promisedFrom, promisedLater, saveTry, setDue, showcaseOf, toPublic } from '../payments/store.js';
import { Problem } from '../problem.js';
import { contractFor } from '../stellar/contracts.js';
import { Asset } from '../stellar/sdk.js';
import { PASSPHRASE } from '../stellar/network.js';
import { contractPaymentId, sendRefused, tokenBalance } from '../stellar/usance.js';
import { cleanName } from '../users/store.js';
import { UUID } from '../uuid.js';
import { startShowcase } from './showcase.js';

const MOST = toUnits('0.5'); // the largest amount a visitor can pay
/** Long enough for the approval to be confirmed (about 5 seconds) and an early try to be refused (about 5 more). */
const DUE_AFTER_MS = 20_000;
const FURTHEST_MS = 30 * 24 * 60 * 60_000; // a visitor can pick a time this far ahead
const WINDOW_MS = 2 * 60 * 60_000;
const VISITOR_WINDOW_MS = 10 * 60_000;
const KEPT = MOST * 10n; // always left for visitors who pay right away
const MOST_LATER = MOST * 10n; // what all visitors together can have waiting for a later day
const MIN_XLM = toUnits('5'); // keeps enough for network fees and the account's minimum balance

/** Runs work one after the other, because Stellar numbers each account's transactions in order. */
function oneAtATime() {
  let queue = Promise.resolve();
  return (work) => {
    const next = queue.then(work);
    queue = next.catch(() => {});
    return next;
  };
}

const windowFrom = (due) => [new Date(due), new Date(due + WINDOW_MS)];

export function createDemo(keys, { onChange }) {
  const { asset, dailyCap, perVisitor } = config.demo;
  const visits = new Map(); // hashed IP address -> times of recent demos
  const payer = keys.demo.publicKey();
  let balance = 0n;
  let hasMoney = false;
  let checkedAt = 0;
  const trying = new Set(); // payments with an early or a second try in progress
  const inOrder = oneAtATime();
  const inTurn = oneAtATime();

  async function checkMoney() {
    checkedAt = Date.now();
    const xlm = Asset.native().contractId(PASSPHRASE);
    const reader = keys.fee.publicKey();
    const [token, demoXlm, feeXlm] = await Promise.all([
      tokenBalance(contractFor(asset).token, payer, reader),
      tokenBalance(xlm, payer, reader),
      tokenBalance(xlm, keys.fee.publicKey(), reader),
    ]);
    balance = token;
    hasMoney = token >= KEPT && demoXlm >= MIN_XLM && feeXlm >= MIN_XLM;
  }

  /** Reading balances takes a second or two, so visitors get the last answer while it refreshes. */
  function refreshMoney() {
    if (Date.now() - checkedAt < 30_000) return;
    checkMoney().catch((error) => console.error('Demo balance check:', error.message));
  }

  async function startedToday() {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS count FROM payments WHERE source = 'demo' AND showcase IS NULL AND created_at > now() - interval '24 hours'`,
    );
    return rows[0].count;
  }

  /** Why the demo can't start right now, or null if it can. */
  async function closedBecause() {
    refreshMoney();
    if (await startedToday() >= dailyCap) return 'demo_daily_cap';
    return hasMoney ? null : 'demo_low';
  }

  /** Payments for a later day hold money back, so there is a limit to them. */
  async function checkLater(units) {
    const [later, promised] = await Promise.all([promisedLater(payer, asset), promisedFrom(null, payer, asset)]);
    if (later + units > MOST_LATER || balance - promised - units < KEPT) throw new Problem('demo_later_full', { status: 409 });
  }

  /** Paid right after the approval: no time was picked, or the picked time is here. */
  const isQuick = (row) => !row.showcase && row.due_at - Date.now() < DUE_AFTER_MS;

  function countVisit(ip) {
    const visitor = createHash('sha256').update(ip).digest('hex');
    const since = Date.now() - VISITOR_WINDOW_MS;
    for (const [key, times] of visits) if (times.at(-1) < since) visits.delete(key);
    const recent = (visits.get(visitor) ?? []).filter((time) => time > since);
    if (recent.length >= perVisitor) throw new Problem('rate_limited', { status: 429 });
    visits.set(visitor, [...recent, Date.now()]);
  }

  async function find(id) {
    const row = await findPayment(id);
    if (row?.source !== 'demo') throw new Problem('not_found', { status: 404 });
    return row;
  }

  /** A visitor's payment. Ours are left as they are, because everyone sees them. */
  async function own(id) {
    if (!UUID.test(id)) throw new Problem('not_found', { status: 404 }); // it can come from the query
    const row = await find(id);
    if (row.showcase) throw new Problem('not_found', { status: 404 });
    return row;
  }

  function write({ name, amount, note, dueAt, showcase }) {
    const id = randomUUID();
    return insertPayment({
      id,
      source: 'demo',
      contractPaymentId: contractPaymentId({ userId: 'demo', source: 'demo', sourceId: id, version: 1 }),
      asset,
      payerAddress: payer,
      payeeName: name,
      payeeAddress: keys.demoPayee.publicKey(),
      amount,
      note,
      dueAt,
      expiresAt: new Date(dueAt.getTime() + WINDOW_MS),
      showcase,
    });
  }

  /** What a person does in their own wallet, done here with the demo key. `action` is approve or cancel. */
  async function sign(action, row) {
    const transaction = await buildSigned(action, row, { seconds: 60 });
    transaction.sign(keys.demo);
    try {
      return await sendSigned(action, row, transaction);
    } finally {
      onChange();
    }
  }

  function approve(id) {
    return inOrder(async () => {
      let row = await find(id);
      if (row.status !== 'planned') return row; // a second click changes nothing
      if (!row.schedule_sent_at) {
        if (isQuick(row)) row = await setDue(id, ...windowFrom(Date.now() + DUE_AFTER_MS)) ?? row;
        else if (!row.showcase) await checkLater(BigInt(row.amount));
      }
      return sign('approve', row);
    });
  }

  function cancel(id) {
    return inOrder(async () => {
      const row = await find(id);
      if (row.status === 'cancelled') return row;
      if (row.status !== 'approved') throw new Problem('payment_changed', { status: 409 });
      return sign('cancel', row);
    });
  }

  /** `example` is one of ours. The approval has its own public transaction, worth showing when a payment fails. */
  const onCalendar = (row) => ({
    ...toPublic(row),
    tries: { early: row.early_hash, again: row.again_hash },
    example: Boolean(row.showcase),
    quick: row.status === 'planned' && isQuick(row),
    approvalHash: ['planned', 'missed'].includes(row.status) ? null : row.schedule_hash,
    cancelHash: row.status === 'cancelled' ? row.cancel_hash : null,
  });

  return {
    get: async (id) => onCalendar(await find(id)),
    checkMoney,

    /** Fills the demo calendar with our own payments. Answers a function that stops it. */
    startShowcase: () => startShowcase({ payer, canPay: () => { refreshMoney(); return hasMoney; }, write, approve }),

    /** The demo calendar: this visitor's payment among ours. Other visitors' payments are left out. */
    async calendar({ id, ...asked }) {
      const { from, to } = readRange(asked);
      refreshMoney();
      const [mine, examples, promised] = await Promise.all([id ? own(id) : null, showcaseOf(payer, asset, { from, to }), promisedFrom(null, payer, asset)]);
      const rows = mine && mine.due_at >= from && mine.due_at < to ? [...examples, mine] : examples;
      return { payment: mine && onCalendar(mine), payments: rows.map(onCalendar), balance: fromUnits(balance), promised: fromUnits(promised) };
    },

    async status() {
      const code = await closedBecause();
      return code ? { available: false, asset, reason: { code } } : { available: true, asset };
    },

    async start(ip, { name = 'Bola', amount = '0.10', note, dueAt: at } = {}) {
      const units = readAmount(amount);
      if (units <= 0n || units > MOST) throw new Problem('demo_amount');
      const payee = cleanName(name);
      const reason = cleanNote(note);
      const dueAt = at === undefined ? new Date() : readDue(at, FURTHEST_MS, 'demo_too_far');
      const code = await closedBecause();
      if (code) throw new Problem(code, { status: 503 });
      if (at !== undefined) await checkLater(units);
      countVisit(ip);
      const row = await write({ name: payee, amount: units, note: reason, dueAt });
      onChange();
      return onCalendar(row);
    },

    async approve(id) {
      await own(id);
      return onCalendar(await approve(id));
    },

    /** Takes back an approval before its time. The contract deletes it. */
    async cancel(id) {
      await own(id);
      return onCalendar(await cancel(id));
    },

    /**
     * Asks the contract to pay before the time (`early`), or after it was paid or cancelled (`again`), and
     * keeps the public refusal. Once each per payment. The one who asks is our second wallet, the one being paid.
     */
    async attempt(id, kind) {
      const row = await own(id);
      const saved = { early: row.early_hash, again: row.again_hash }[kind];
      if (saved) return onCalendar(row);
      if (!{ early: ['approved'], again: ['paid', 'cancelled'] }[kind].includes(row.status) || trying.has(id)) throw new Problem('payment_changed', { status: 409 });
      trying.add(id);
      try {
        const { code, hash, status, at } = await inTurn(() => sendRefused(keys.demoPayee, contractFor(asset).id, row.contract_payment_id));
        // Only a refusal for the right reason is proof. One that arrived after the due time isn't.
        if (kind === 'early' && (code !== 'too_early' || at >= row.due_at)) throw new Problem('too_late_to_try', { status: 409 });
        if (status !== 'FAILED' || (kind === 'again' && code !== 'used')) throw new Problem('server', { status: 502 });
        return onCalendar(await saveTry(id, kind, hash));
      } finally {
        trying.delete(id);
      }
    },
  };
}
