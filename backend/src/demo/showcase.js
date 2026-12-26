// Keeps the demo calendar full with real payments from our demo wallet. A few are written for each coming
// day. Most are approved and go out on time through the normal payment loop. Some are left without an
// approval, so they turn to Missed. Now and then one asks for more than the wallet holds, and really fails.
import { config } from '../config.js';
import { toUnits } from '../money.js';
import { showcaseOf } from '../payments/store.js';

const DAY_MS = 24 * 60 * 60_000;
const DAYS_AHEAD = 9;
const FAIL_EVERY_MS = 5 * DAY_MS;
const EVERY_MS = 6 * 60 * 60_000;
const TRY_AGAIN_MS = 60_000;

/** What goes on each day, in turn. Hours are UTC. */
const DAYS = [
  [{ name: 'Tunde', amount: '0.30', note: 'Logo design', hour: 10 }],
  [{ name: 'Musa', amount: '0.20', note: 'Ride to the workshop', hour: 9, left: true }, { name: 'Ngozi', amount: '0.45', note: 'Translation, two pages', hour: 13 }],
  [{ name: 'Zainab', amount: '0.15', note: 'Social media posts', hour: 12 }],
  [{ name: 'Chidi', amount: '0.50', note: 'Website hosting', hour: 15, left: true }],
  [{ name: 'Ada', amount: '0.25', note: 'Blog post', hour: 10 }, { name: 'Tunde', amount: '0.35', note: 'Flyer design', hour: 14 }],
];
/** More than the demo wallet ever holds. Friendbot gives 10,000 XLM and Circle's faucet 20 USDC. */
const TOO_MUCH = { XLM: '25000', USDC: '500' };

/** Every payment there should be by now. `left` means nobody approves it. */
function plan(rows) {
  const soon = new Date(Date.now() + TRY_AGAIN_MS);
  const today = Math.floor(Date.now() / DAY_MS);
  const wanted = [];
  if (!rows.some((row) => row.showcase === 'first')) wanted.push({ place: 'first', name: 'Ada', amount: '0.40', note: 'Homepage copy', dueAt: soon });
  if (!rows.some((row) => row.showcase === 'missed')) wanted.push({ place: 'missed', name: 'Chidi', amount: '0.20', note: 'Photo editing', dueAt: soon, left: true });
  const failedLately = rows.some((row) => row.showcase.startsWith('short/') && Date.now() - row.due_at < FAIL_EVERY_MS);
  if (!failedLately) wanted.push({ place: `short/${today}`, name: 'Tunde', amount: TOO_MUCH[config.demo.asset], note: 'New laptop', dueAt: soon });
  for (let day = today + 1; day <= today + DAYS_AHEAD; day += 1) {
    DAYS[day % DAYS.length].forEach((item, i) => {
      wanted.push({ ...item, place: `${day}/${i}`, dueAt: new Date(day * DAY_MS + item.hour * 60 * 60_000) });
    });
  }
  return wanted;
}

/**
 * Starts filling the calendar, and tops it up every few hours. `write` adds a payment and `approve` signs it.
 * Approvals go one at a time, so a visitor waits for one of ours at most.
 */
export function startShowcase({ payer, canPay, write, approve }) {
  let stopped = false;
  let timer;

  async function fill() {
    if (!canPay()) return TRY_AGAIN_MS;
    const rows = await showcaseOf(payer, config.demo.asset);
    for (const { name, amount, note, dueAt, place, left } of plan(rows)) {
      if (stopped) return null;
      const row = rows.find((r) => r.showcase === place) ?? await write({ name, amount: toUnits(amount), note, dueAt, showcase: place });
      if (!left && row.status === 'planned' && !row.schedule_sent_at) await approve(row.id);
    }
    return EVERY_MS;
  }

  async function round() {
    const pause = await fill().catch((error) => {
      if (!stopped) console.error('Demo calendar, will try again:', error.message);
      return TRY_AGAIN_MS;
    });
    if (!stopped) timer = setTimeout(round, pause);
  }

  const current = round();
  return () => { stopped = true; clearTimeout(timer); return current; };
}
