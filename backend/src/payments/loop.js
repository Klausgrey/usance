// The payment loop. Each round settles anything uncertain, then pays what is due, one payment
// at a time. After a restart it does exactly the same, so nothing is forgotten.
//
// Rounds are ten seconds apart while a payment is close. When nothing is coming up the loop
// sleeps, so a database that pauses when idle (such as Neon) can pause.
import { fromUnits } from '../money.js';
import { contractFor } from '../stellar/contracts.js';
import { refusalFrom } from '../stellar/errors.js';
import { Refused, hashOf, lookUp, prepare, submit, validUntil } from '../stellar/network.js';
import { executeOperation, isPending, tokenBalance } from '../stellar/usance.js';
import { recoverSigned } from './signed.js';
import {
  claimDue, holdChanged, markMissed, markNotPaid, markPaid, markUnsure, nextWorkAt, release, saveExecute, sendingPayments, sentSigned,
} from './store.js';

const EVERY_MS = 10_000;
const LONGEST_SLEEP_MS = 60 * 60_000;
const VALID_SECONDS = 60; // how long the network may accept an `execute` we sent

const log = (row, text) => console.log(`Payment ${row.id}: ${text}`);

/**
 * Starts the loop. Call `wake` after adding or approving a payment. `stop` lets the payment
 * in progress finish first. `sync` reads calendars, and is null without Google credentials.
 */
export function startLoop(feeKey, sync) {
  let stopped = false;
  let running = false;
  let woken = false;
  let timer;
  let current = Promise.resolve();

  function plan(ms) {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(tick, ms);
  }
  async function round() {
    running = true;
    woken = false;
    let pause = EVERY_MS;
    try {
      await runOnce({ feeKey, sync }, () => stopped);
      pause = pauseUntil(await nextWorkAt());
    } catch (error) {
      console.error('Payment loop:', error.message);
    }
    running = false;
    plan(woken ? 0 : pause);
  }
  function tick() {
    current = round();
  }

  tick();
  return {
    wake: () => {
      if (running) woken = true;
      else plan(0);
    },
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      return current;
    },
  };
}

/** Never less than one second or more than an hour. Ten seconds while a result is still open. */
function pauseUntil(date) {
  if (!date) return LONGEST_SLEEP_MS;
  const left = date.getTime() - Date.now();
  return left <= 0 ? EVERY_MS : Math.min(Math.max(left, 1000), LONGEST_SLEEP_MS);
}

async function runOnce(tools, isStopped) {
  await each(await sentSigned('approve'), (row) => recoverSigned('approve', row));
  await each(await sentSigned('cancel'), (row) => recoverSigned('cancel', row));
  await each(await sendingPayments(), (row) => recover(row, tools));
  await markMissed();
  while (!isStopped()) {
    const row = await claimDue();
    if (!row) break;
    await each([row], (due) => pay(due, tools));
  }
}

/** Runs one after the other. A payment that throws keeps its state and doesn't hold up the rest. */
async function each(rows, work) {
  for (const row of rows) {
    try {
      await work(row);
    } catch (error) {
      console.error(`Payment ${row.id}: ${error.message}`);
    }
  }
}

/** The calendar has the last word. True only if the event still asks for exactly this payment. */
async function checkEvent(row, sync) {
  try {
    if (await sync.stillWanted(row)) return true;
    log(row, 'its event changed, so it will not be paid');
    await holdChanged(row.id);
  } catch (error) {
    log(row, `couldn't check its event (${error.message})`);
    if (row.expires_at < Date.now()) await markNotPaid(row.id, { code: 'window_closed' });
    else await release(row.id, 15);
  }
  return false;
}

async function pay(row, { feeKey, sync }) {
  if (row.source === 'calendar' && !(sync && await checkEvent(row, sync))) return null;
  let transaction;
  try {
    transaction = await prepare(feeKey.publicKey(), executeOperation(contractFor(row.asset).id, row.contract_payment_id), { seconds: VALID_SECONDS });
  } catch (error) {
    // Nothing was sent, so it is safe to refuse it or put it back in line.
    if (error instanceof Refused) return refuse(row, error.simulation, feeKey);
    log(row, `couldn't reach Stellar, will try again (${error.message})`);
    return release(row.id, 15);
  }
  transaction.sign(feeKey);
  const hash = hashOf(transaction);
  if (!await saveExecute(row.id, hash, validUntil(transaction))) return null;
  log(row, `sending ${hash}`);
  try {
    return await settle(row, await submit(transaction), sync);
  } catch (error) {
    log(row, `lost contact after sending, will look it up (${error.message})`);
    return markUnsure(row.id);
  }
}

async function refuse(row, simulation, feeKey) {
  const code = refusalFrom(simulation);
  if (code === 'too_early') return release(row.id, 5);
  if (!code) {
    log(row, `dry run failed, will try again (${simulation.error.slice(0, 200)})`);
    return release(row.id, 30);
  }
  log(row, `not paid, ${code}`);
  if (code !== 'low_balance') return markNotPaid(row.id, { code });
  const balance = await tokenBalance(contractFor(row.asset).token, row.payer_address, feeKey.publicKey());
  return markNotPaid(row.id, { code, balance: fromUnits(balance), needed: fromUnits(row.amount), asset: row.asset });
}

/** Records a known result. Anything not known yet stays `sending` and is looked up again. */
async function settle(row, { status, result }, sync) {
  switch (status) {
    case 'SUCCESS':
      log(row, 'paid');
      return finish(await markPaid(row.id, new Date(Number(result.createdAt) * 1000)), sync);
    case 'FAILED': // no money moved, and the next dry run will say why
    case 'REFUSED':
    case 'EXPIRED':
      log(row, `did not go through (${status}), will try again`);
      return release(row.id, 5);
    default:
      return markUnsure(row.id);
  }
}

/** Tells the calendar. The money has already moved, so a failure here only waits for the next calendar read. */
async function finish(row, sync) {
  if (row?.source === 'calendar' && sync) await sync.paid(row).catch((error) => log(row, `couldn't write "Paid" yet (${error.message})`));
}

/** A payment found in `sending`: find out what really happened before doing anything else. */
async function recover(row, { feeKey, sync }) {
  if (!row.execute_hash) {
    log(row, 'stopped before anything was sent, back in line');
    return release(row.id, 0);
  }
  const outcome = await lookUp(row.execute_hash, row.execute_valid_until);
  log(row, `looked up ${row.execute_hash}: ${outcome.status}`);
  if (outcome.status !== 'UNKNOWN') return settle(row, outcome, sync);
  // Too old for the RPC server to remember, so ask the contract itself.
  const pending = await isPending(contractFor(row.asset).id, row.contract_payment_id, feeKey.publicKey());
  return pending ? release(row.id, 0) : markNotPaid(row.id, { code: 'used' });
}
