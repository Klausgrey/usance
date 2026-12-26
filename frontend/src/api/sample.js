// SAMPLE DATA. Nothing here touches Stellar or Google and no money moves.
// It answers in the same shape as http.js so the screens can be built and checked
// without a server. It is left out of the production build.
import { HOUR, addDays } from '../lib/dates.js';
import { fromUnits, remaining, toUnits } from '../lib/money.js';
import { Problem } from './problem.js';

const PEOPLE = [
  { id: 'bola', name: 'Bola', address: 'GABI5LGHLR52I6BUVQPOYKEEW4E4ZVF6YIK2LN6PSMORNC775HDMELJO' },
  { id: 'ada', name: 'Ada', address: 'GDW3U3TOMKTYAJQYLMFOU2YLIJMPT45YBRA2YKXY7P3JE5KNY5UGDVAF' },
  { id: 'chidi', name: 'Chidi', address: 'GCHK46VHVPKKGKH6ONSOWXQYH5ISL7L7YRKW3OCXLAKFHDS5THB2AEEE' },
  { id: 'tunde', name: 'Tunde', address: 'GDFMVNGZJNZ6JDJW74LQKERLDREPRQ3VZTZJ4J26KSSJCIOOIJQXHQKU' },
];
const WALLET = 'GCP3ENLIU27CF6MKK7VJMZ7IGLPCGTWT63N2X352O3QBCNHFOZNUO2KX';
const BALANCE = '85';
const STORE = 'usance-sample';
const DEMO_DELAY = 20_000;

const wait = (ms = 350) => new Promise((resolve) => { setTimeout(resolve, ms); });
const copy = (value) => structuredClone(value);
const newId = () => Math.random().toString(36).slice(2, 10);

/** Today plus some days, at a fixed hour. */
function at(days, hour, minute = 0) {
  const date = addDays(new Date(), days);
  date.setHours(hour, minute, 0, 0);
  return date;
}

function payment(name, amount, dueAt, status, extra = {}) {
  const person = PEOPLE.find((p) => p.name === name);
  return {
    id: newId(), source: 'calendar', name, address: person.address, amount, asset: 'USDC',
    dueAt: dueAt.toISOString(), expiresAt: new Date(dueAt.getTime() + 2 * HOUR).toISOString(),
    status, note: null, reason: null, changed: false, unsure: false, paidAt: null, hash: null, ...extra,
  };
}

function firstState() {
  return {
    signedIn: false,
    me: { email: 'you@example.com', google: 'ok', wallet: null, weeklyLimit: null, people: [] },
    payments: [
      payment('Ada', '45', at(-4, 11), 'paid', { note: 'Homepage copy', paidAt: at(-4, 11).toISOString() }),
      payment('Tunde', '120', at(-3, 15), 'not_paid', { note: 'New laptop', reason: { code: 'low_balance', balance: '85', needed: '120', asset: 'USDC' } }),
      payment('Chidi', '15', at(-2, 9, 30), 'missed', { note: 'Photo editing', reason: { code: 'not_approved' } }),
      payment('Ada', '10', at(-1, 13), 'cancelled'),
      payment('Chidi', '7.5', at(0, 9), 'sending', { unsure: true }),
      payment('Tunde', '30', at(1, 10), 'approved', { note: 'Logo design' }),
      payment('Bola', '20', at(1, 14), 'planned', { note: 'Poster design' }),
      payment('Ada', '25', at(3, 12), 'approved', { changed: true }),
      payment('Chidi', '15', at(4, 16), 'planned', { note: 'Website hosting' }),
    ],
    rejected: [
      { id: 'r1', title: 'Pay Bola twenty USDC', startsAt: at(1, 17).toISOString(), reason: { code: 'title' } },
      { id: 'r2', title: 'Pay Kemi 12 USDC', startsAt: at(2, 11).toISOString(), reason: { code: 'unknown_person', name: 'Kemi' } },
    ],
    demos: [],
  };
}

const state = JSON.parse(sessionStorage.getItem(STORE)) ?? firstState();
const save = () => sessionStorage.setItem(STORE, JSON.stringify(state));

function find(list, wanted) {
  const found = list.find((item) => item.id === wanted);
  if (!found) throw new Problem('not_found');
  return found;
}

/** Plays the part of the payment loop: due and approved, then sending, then paid. */
function advance(item) {
  const start = Math.max(new Date(item.dueAt), item.approvedAt ?? 0);
  const since = Date.now() - start;
  if (item.status === 'planned' && Date.now() > new Date(item.expiresAt)) {
    Object.assign(item, { status: 'missed', reason: { code: 'not_approved' } });
  }
  if (item.status === 'approved' && !item.changed && since > 3000) item.status = 'sending';
  if (item.status === 'sending' && !item.unsure && since > 9000) {
    Object.assign(item, { status: 'paid', paidAt: new Date(start + 9000).toISOString() });
  }
  save();
  return copy(item);
}

export async function getConfig() {
  return { network: 'testnet', google: true, demo: { available: true, asset: 'USDC' } };
}

/** The same counts the server sends with each person. */
function me() {
  const count = (name, status) => state.payments.filter((p) => p.name.toLowerCase() === name.toLowerCase() && p.status === status && !p.changed).length;
  const walletApproved = state.me.wallet ? state.payments.filter((p) => p.status === 'approved' && !p.changed).length : 0;
  return copy({ ...state.me, walletApproved, people: state.me.people.map((p) => ({ ...p, planned: count(p.name, 'planned'), approved: count(p.name, 'approved') })) });
}

export async function getMe() {
  await wait(80);
  return state.signedIn ? me() : null;
}

export async function signIn() {
  state.signedIn = true;
  save();
  window.location.assign('/calendar');
}

export async function signOut() {
  state.signedIn = false;
  save();
}

export async function connectWallet() {
  await wait();
  state.me.wallet = WALLET;
  state.wallet = 'empty';
  save();
  return me();
}

export async function disconnectWallet() {
  await wait();
  state.me.wallet = null;
  save();
  return me();
}

export async function fundWallet() {
  await wait(900);
  state.wallet = 'no_usdc';
  save();
}

export async function addUsdc() {
  await wait(900);
  state.wallet = 'ready';
  save();
}

export async function saveLimit(amount) {
  await wait();
  state.me.weeklyLimit = amount;
  save();
  return me();
}

export async function addPerson({ name, address }) {
  await wait();
  if (state.me.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new Problem('duplicate_name');
  state.me.people.push({ id: newId(), name, address });
  save();
  return me();
}

export async function removePerson(personId) {
  await wait();
  state.me.people = state.me.people.filter((p) => p.id !== personId);
  save();
  return me();
}

const COUNTED = ['approved', 'sending', 'paid'];

function usedBetween(start, end) {
  const units = state.payments
    .filter((p) => COUNTED.includes(p.status) && new Date(p.dueAt) >= start && new Date(p.dueAt) < end)
    .reduce((sum, p) => sum + toUnits(p.amount), 0n);
  return fromUnits(units);
}

export async function getCalendar(from, to) {
  await wait(120);
  const inRange = (date) => new Date(date) >= from && new Date(date) < to;
  const today = new Date();
  const monday = addDays(new Date(today.getFullYear(), today.getMonth(), today.getDate()), -((today.getDay() + 6) % 7));
  return {
    payments: state.payments.filter((p) => inRange(p.dueAt)).map(advance),
    rejected: copy(state.rejected.filter((r) => inRange(r.startsAt))),
    wallet: state.me.wallet && state.wallet,
    balance: state.me.wallet && (state.wallet === 'ready' ? BALANCE : '0'),
    promised: state.me.wallet && fromUnits(state.payments.map(advance).filter((p) => p.status === 'approved').reduce((sum, p) => sum + toUnits(p.amount), 0n)),
    limit: { weekly: state.me.weeklyLimit, used: usedBetween(monday, addDays(monday, 7)) },
  };
}

export async function addPayment({ personId, amount, note, dueAt }) {
  await wait(600);
  const { name, address } = find(state.me.people, personId);
  const item = { ...payment('Bola', amount, new Date(dueAt), 'planned'), name, address, note: note || null };
  state.payments.push(item);
  save();
  return copy(item);
}

export async function removePayment(paymentId) {
  await wait(600);
  state.payments = state.payments.filter((p) => p.id !== paymentId);
  save();
}

export async function approve({ id }) {
  await wait(900);
  const item = find(state.payments, id);
  if (toUnits(item.amount) > toUnits(BALANCE)) throw new Problem('low_balance', { balance: BALANCE, needed: item.amount });
  if (state.me.weeklyLimit) {
    const day = new Date(item.dueAt);
    const monday = addDays(new Date(day.getFullYear(), day.getMonth(), day.getDate()), -((day.getDay() + 6) % 7));
    const left = remaining(state.me.weeklyLimit, usedBetween(monday, addDays(monday, 7)));
    if (toUnits(item.amount) > toUnits(left)) throw new Problem('over_limit', { left });
  }
  Object.assign(item, { status: 'approved', approvedAt: Date.now() });
  return advance(item);
}

export async function cancel({ id }) {
  await wait(900);
  const item = find(state.payments, id);
  Object.assign(item, item.changed ? { status: 'planned', changed: false } : { status: 'cancelled' });
  save();
  return copy(item);
}

export async function startDemo({ name, amount, note, dueAt }) {
  await wait();
  const item = { ...payment('Bola', amount, dueAt ? new Date(dueAt) : new Date(), 'planned'), name, quick: !dueAt, note: note || null, tries: { early: null, again: null }, example: false, approvalHash: null, cancelHash: null };
  state.demos.push(item);
  save();
  return copy(item);
}

/** The first payments of the sample calendar, and the visitor's own. */
export async function getDemoCalendar(from, to, demoId) {
  await wait(120);
  const inRange = (p) => new Date(p.dueAt) >= from && new Date(p.dueAt) < to;
  const mine = demoId ? advance(find(state.demos, demoId)) : null;
  const examples = firstState().payments.filter((p) => !p.changed && !p.unsure).map((p, i) => ({ ...p, id: `example-${i}`, tries: { early: null, again: null }, example: true, approvalHash: null, cancelHash: null }));
  return { payment: mine, payments: [...examples, ...(mine ? [mine] : [])].filter(inRange), balance: BALANCE, promised: '30' };
}

export async function tryDemo(demoId, kind) {
  await wait(1500);
  const item = find(state.demos, demoId);
  item.tries[kind] = 'sample';
  save();
  return copy(item);
}

export async function getDemo(demoId) {
  await wait(80);
  return advance(find(state.demos, demoId));
}

export async function approveDemo(demoId) {
  await wait(900);
  const item = find(state.demos, demoId);
  if (item.quick) Object.assign(item, { dueAt: new Date(Date.now() + DEMO_DELAY).toISOString(), expiresAt: new Date(Date.now() + DEMO_DELAY + 2 * HOUR).toISOString() });
  Object.assign(item, { status: 'approved', quick: false, approvedAt: Date.now() });
  return advance(item);
}

export async function cancelDemo(demoId) {
  await wait(900);
  const item = find(state.demos, demoId);
  if (item.status !== 'approved') throw new Problem('payment_changed');
  item.status = 'cancelled';
  save();
  return copy(item);
}
