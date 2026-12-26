// The judge demo: a sample payment from our own test wallet, on the real testnet.
// The approval is signed here with the demo key. Real users always sign in their own wallet.
import { createHash, randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { pool } from '../db.js';
import { toUnits } from '../money.js';
import { buildSigned, sendSigned } from '../payments/signed.js';
import { findPayment, insertPayment } from '../payments/store.js';
import { Problem } from '../problem.js';
import { contractFor } from '../stellar/contracts.js';
import { Asset } from '../stellar/sdk.js';
import { PASSPHRASE } from '../stellar/network.js';
import { contractPaymentId, tokenBalance } from '../stellar/usance.js';

const AMOUNT = toUnits('0.1');
const DUE_IN_MS = 2 * 60_000;
const WINDOW_MS = 2 * 60 * 60_000;
const VISITOR_WINDOW_MS = 10 * 60_000;
const MIN_XLM = toUnits('5'); // keeps enough for network fees and the account's minimum balance

export function createDemo(keys, { onChange }) {
  const { asset, dailyCap, perVisitor } = config.demo;
  const visits = new Map(); // hashed IP address -> times of recent demos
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
      tokenBalance(contractFor(asset).token, keys.demo.publicKey(), reader),
      tokenBalance(xlm, keys.demo.publicKey(), reader),
      tokenBalance(xlm, keys.fee.publicKey(), reader),
    ]);
    hasMoney = token >= AMOUNT * 10n && demoXlm >= MIN_XLM && feeXlm >= MIN_XLM;
  }

  /** Reading balances takes a second or two, so visitors get the last answer while it refreshes. */
  function refreshMoney() {
    if (Date.now() - checkedAt < 30_000) return;
    checkMoney().catch((error) => console.error('Demo balance check:', error.message));
  }

  async function startedToday() {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS count FROM payments WHERE source = 'demo' AND created_at > now() - interval '24 hours'`,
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

  return {
    find,
    checkMoney,

    async status() {
      const code = await closedBecause();
      return code ? { available: false, asset, reason: { code } } : { available: true, asset };
    },

    async start(ip) {
      const code = await closedBecause();
      if (code) throw new Problem(code, { status: 503 });
      countVisit(ip);
      const id = randomUUID();
      const dueAt = new Date(Date.now() + DUE_IN_MS);
      const row = await insertPayment({
        id,
        source: 'demo',
        contractPaymentId: contractPaymentId({ userId: 'demo', source: 'demo', sourceId: id, version: 1 }),
        asset,
        payerAddress: keys.demo.publicKey(),
        payeeName: 'Bola',
        payeeAddress: keys.demoPayee.publicKey(),
        amount: AMOUNT,
        dueAt,
        expiresAt: new Date(dueAt.getTime() + WINDOW_MS),
      });
      onChange();
      return row;
    },

    approve(id) {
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
    },
  };
}
