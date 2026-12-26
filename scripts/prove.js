// Shows on testnet that the contract keeps its promises, and prints a public link for each:
// a payment goes out on time, an early one is refused, a second one is refused, a cancelled
// one is refused. It also measures the fee for scheduling 1 and 10 payments.
//
//   cd backend && npm run prove:contract
//   cd backend && npm run prove:contract -- USDC    (run DEMO_ASSET=USDC npm run keys first, and give the demo wallet test USDC)
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Keypair } from '../backend/src/stellar/sdk.js';
import { build, ensureFunded, explorerUrl, requireTestnet, run, server } from '../backend/src/stellar/network.js';
import { refusalFrom } from '../backend/src/stellar/errors.js';
import { loadKeys } from '../backend/src/keys.js';
import { cancelOperation, executeOperation, scheduleOperation, sendRefused, tokenBalance } from '../backend/src/stellar/usance.js';

const name = process.argv[2] ?? 'XLM';
const { contracts } = JSON.parse(await readFile(new URL('../deployments.json', import.meta.url)));
const contract = contracts[name];
if (!contract) throw new Error(`No ${name} contract in deployments.json`);

const AMOUNT = 1_000_000n; // 0.10
const HOUR = 3_600_000;
const newPayment = (payee, inMs) => ({
  id: randomBytes(32).toString('hex'),
  payee,
  amount: AMOUNT,
  dueAt: Date.now() + inMs,
  expiresAt: Date.now() + inMs + 2 * HOUR,
});
const xlm = (stroops) => `${(Number(stroops) / 1e7).toFixed(4)} XLM`;
const say = (text, hash) => console.log(`${text}\n  ${explorerUrl(hash)}`);

await requireTestnet();
const keys = name === 'XLM' ? null : (await loadKeys()).keys; // new accounts have no test USDC
const payer = keys?.demo ?? Keypair.random();
const helper = Keypair.random(); // pays network fees, like the server will
const payee = keys?.demoPayee ?? Keypair.random();
await Promise.all([payer, helper, payee].map((key) => ensureFunded(key.publicKey())));

async function schedule(payments) {
  const { sequence } = await server.getLatestLedger();
  const outcome = await run(payer, scheduleOperation(contract.id, payer.publicKey(), payments, sequence));
  return { ...outcome, fee: outcome.result.resultXdr.feeCharged };
}

/** Why a dry run is refused, or null if it would work. */
async function refusal(payment) {
  return refusalFrom(await server.simulateTransaction(await build(helper.publicKey(), executeOperation(contract.id, payment.id))));
}

async function showRefused(label, payment, expected) {
  const { code, hash, status } = await sendRefused(helper, contract.id, payment.id);
  if (code !== expected) throw new Error(`${label}: expected ${expected}, got ${code}`);
  if (status !== 'FAILED') throw new Error(`${label}: expected FAILED, got ${status}`);
  say(`${label}: refused, ${code}`, hash);
}

/** What someone holds, read from the token contract itself. */
const balance = (key = payee) => tokenBalance(contract.token, key.publicKey(), helper.publicKey());

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Too early means the network clock isn't there yet, so wait a little and look again. */
async function waitUntilDue(payment) {
  await sleep(Math.max(0, payment.dueAt - Date.now()));
  while (await refusal(payment) === 'too_early') await sleep(2000);
}

if (await balance(payer) < AMOUNT) throw new Error(`${payer.publicKey()} has no test ${name}. Get some first.`);
console.log(`Contract ${contract.id}, paying in test ${name}\n`);

const payment = newPayment(payee.publicKey(), 45_000);
const one = await schedule([payment]);
say(`Scheduled 1 payment, fee ${xlm(one.fee)}`, one.hash);

await showRefused('Paid too early', payment, 'too_early');

const before = await balance();
await waitUntilDue(payment);
const paid = await run(helper, executeOperation(contract.id, payment.id));
say(`Paid on time, fee ${xlm(paid.result.resultXdr.feeCharged)}`, paid.hash);
const received = await balance() - before;
if (received !== AMOUNT) throw new Error(`The payee received ${received} units instead of ${AMOUNT}`);
console.log(`  The payee's balance went up by exactly ${received} units (0.10)`);

await showRefused('Paid a second time', payment, 'used');

const ten = Array.from({ length: 10 }, () => newPayment(payee.publicKey(), HOUR));
const batch = await schedule(ten);
say(`Scheduled 10 payments in one signature, fee ${xlm(batch.fee)}`, batch.hash);

const cancelled = await run(payer, cancelOperation(contract.id, ten[0].id));
say('Cancelled one of them', cancelled.hash);
await showRefused('Paid after cancelling', ten[0], 'used');

console.log('\nEverything above was confirmed by the network.');
