// The judge demo: a sample payment from our own test wallet, on the real testnet.
// The approval is signed here with the demo key. Real users always sign in their own wallet.
import { createHash, randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { pool } from '../db.js';
import { fromUnits, toUnits } from '../money.js';
import { readRange } from '../payments/range.js';
import { buildSigned, sendSigned } from '../payments/signed.js';
import { findPayment, insertPayment, promisedFrom, showcaseOf, toPublic } from '../payments/store.js';
import { Problem } from '../problem.js';
import { contractFor } from '../stellar/contracts.js';
import { Asset } from '../stellar/sdk.js';
import { PASSPHRASE } from '../stellar/network.js';
import { contractPaymentId, tokenBalance } from '../stellar/usance.js';
import { startShowcase } from './showcase.js';

const AMOUNT = toUnits('0.1');
const DUE_IN_MS = 2 * 60_000;
const WINDOW_MS = 2 * 60 * 60_000;
const VISITOR_WINDOW_MS = 10 * 60_000;
const MIN_XLM = toUnits('5'); // keeps enough for network fees and the account's minimum balance

export function createDemo(keys, { onChange }) {
  const { asset, dailyCap, perVisitor } = config.demo;
  const visits = new Map(); // hashed IP address -> times of recent demos
  const payer = keys.demo.publicKey();
  let balance = 0n;
  let hasMoney = false;
  let checkedAt = 0;
  let queue = Promise.resolve();

  /** One demo approval at a time, because Stellar numbers each account's transactions in order. */
  function inOrder(work) {
    const next = queue.then(work);
    queue = next.catch(() => {});
    return next;
  }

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
    hasMoney = token >= AMOUNT * 10n && demoXlm >= MIN_XLM && feeXlm >= MIN_XLM;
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

  function write({ name, amount, dueAt, showcase }) {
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
      dueAt,
      expiresAt: new Date(dueAt.getTime() + WINDOW_MS),
      showcase,
    });
  }

  function approve(id) {
    return inOrder(async () => {
      const row = await find(id);
      if (row.status !== 'planned') return row; // a second click changes nothing
      const transaction = await buildSigned('approve', row, { seconds: 60 });
      transaction.sign(keys.demo);
      try {
        return await sendSigned('approve', row, transaction);
      } finally {
        onChange();
      }
    });
  }

  /** `example` is one of ours. The approval has its own public transaction, worth showing when a payment fails. */
  const onCalendar = (row) => ({
    ...toPublic(row),
    example: Boolean(row.showcase),
    approvalHash: ['planned', 'missed'].includes(row.status) ? null : row.schedule_hash,
  });

  return {
    find,
    checkMoney,

    /** Fills the demo calendar with our own payments. Answers a function that stops it. */
    startShowcase: () => startShowcase({ payer, canPay: () => { refreshMoney(); return hasMoney; }, write, approve }),

    /** The demo calendar: this visitor's payment among ours. Other visitors' payments are left out. */
    async calendar(id, asked) {
      const { from, to } = readRange(asked);
      refreshMoney();
      const [own, examples, promised] = await Promise.all([find(id), showcaseOf(payer, asset, { from, to }), promisedFrom(null, payer, asset)]);
      const rows = own.showcase || own.due_at < from || own.due_at >= to ? examples : [...examples, own];
      return { payment: onCalendar(own), payments: rows.map(onCalendar), balance: fromUnits(balance), promised: fromUnits(promised) };
    },

    async status() {
      const code = await closedBecause();
      return code ? { available: false, asset, reason: { code } } : { available: true, asset };
    },

    async start(ip) {
      const code = await closedBecause();
      if (code) throw new Problem(code, { status: 503 });
      countVisit(ip);
      const row = await write({ name: 'Bola', amount: AMOUNT, dueAt: new Date(Date.now() + DUE_IN_MS) });
      onChange();
      return row;
    },

    /** Only a visitor's own payment. Ours are left as they are, because everyone sees them. */
    async approve(id) {
      if ((await find(id)).showcase) throw new Problem('not_found', { status: 404 });
      return approve(id);
    },
  };
}
