import { api, isSample } from '../api/index.js';
import { problemText, rejectionText, statusWord } from '../lib/copy.js';
import { addDays, dateKey, longDate, startOfWeek, time, weekTitle } from '../lib/dates.js';
import { announce, onActions, repeat, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { calendarUrl } from '../lib/links.js';
import { remaining, showAmount } from '../lib/money.js';
import { calendar } from './calendar.js';
import { back, forward } from './icons.js';
import { panel } from './panel.js';

function summary({ balance, limit }) {
  return html`
    ${balance === null ? 'Connect a wallet to see your balance.' : html`<span>Balance <strong>${showAmount(balance)} USDC</strong></span>`}
    ${limit.weekly
      ? html`<span>Left this week <strong>${showAmount(remaining(limit.weekly, limit.used))} of ${showAmount(limit.weekly)} USDC</strong></span>`
      : html`<span><a href="/setup">Set a weekly limit</a> to catch typing mistakes.</span>`}`;
}

function rejectedEvents(rejected) {
  if (!rejected.length) return null;
  return html`<section class="rejected"><h2>${rejected.length === 1 ? 'One event can’t be paid' : `${rejected.length} events can’t be paid`}</h2>
    <ul>${rejected.map((event) => html`<li><strong>${event.title}</strong><span>${longDate(event.startsAt)}, ${time(event.startsAt)}</span>
      <p>${rejectionText(event.reason)}</p></li>`)}</ul></section>`;
}

/** The main screen: every payment this week, and a panel for the one that is open. */
export async function week(root, { me, query, signal, navigate }) {
  if (!me) {
    paint(root, html`<div class="page-top"><h1>Your week</h1><p>Connect Google first. Then payments you write in your calendar show up here.</p>
      <p><a class="button" href="/setup">Go to setup</a></p></div>`);
    return;
  }

  const from = query.get('from');
  const start = startOfWeek(/^\d{4}-\d{2}-\d{2}$/.test(from) ? new Date(`${from}T12:00`) : new Date());
  if (Number.isNaN(start.getTime())) return navigate('/week');
  const today = new Date();
  const isThisWeek = startOfWeek(today).getTime() === start.getTime();
  let data = await api.getWeek(start);
  if (signal.aborted) return;
  // On a phone, open this week on today and other weeks on their first payment.
  const firstDue = data.payments.map((p) => p.dueAt).sort()[0];
  let day = dateKey(isThisWeek ? today : firstDue ?? start);
  let openId = null;
  let landedId = null;
  let busy = false;

  paint(root, html`
    ${me.google === 'reconnect' && html`<div class="alert"><p>Google stopped sharing your calendar with Usance. Payments you already approved are on hold until you reconnect.</p>
      <button type="button" class="button" data-action="reconnect">Reconnect Google</button></div>`}
    <div class="window">
      <div class="toolbar">
        <nav class="week-nav" aria-label="Weeks">
          <a class="pill" href="/week" ${isThisWeek && html`aria-current="page"`}>Today</a>
          <a class="round" href="/week?from=${dateKey(addDays(start, -7))}" aria-label="Earlier week">${back}</a>
          <a class="round" href="/week?from=${dateKey(addDays(start, 7))}" aria-label="Later week">${forward}</a>
        </nav>
        <h1 class="toolbar-title">${weekTitle(start)}</h1>
        <p class="summary"></p>
      </div>
      <div class="workspace"><div class="workspace-week"></div><aside class="panel" aria-labelledby="panel-title" hidden></aside></div>
    </div>
    <div class="below"></div>`);
  const grid = root.querySelector('.workspace-week');
  const side = root.querySelector('.panel');
  const workspace = root.querySelector('.workspace');

  const draw = () => {
    const open = data.payments.find((p) => p.id === openId);
    paint(root.querySelector('.summary'), summary(data));
    paint(grid, calendar({ start, payments: data.payments, day, selectedId: open?.id, landedId }));
    workspace.classList.toggle('workspace-open', Boolean(open));
    side.hidden = !open;
    paint(side, open ? panel(open, { isSample, noWallet: !me.wallet }) : '');
    paint(root.querySelector('.below'), html`
      ${data.payments.length === 0 && html`<section class="empty"><h2>Nothing to pay this week</h2>
        <p>Open your “Payments” calendar and add an event called “Pay Bola 20 USDC” at the time you want. It shows up here within a minute.</p>
        <p><a class="button button-plain" href="${calendarUrl}" target="_blank" rel="noopener">Open Google Calendar</a></p></section>`}
      ${rejectedEvents(data.rejected)}`);
  };

  const refresh = async () => {
    const next = await api.getWeek(start);
    if (signal.aborted) return;
    for (const payment of next.payments) {
      const before = data.payments.find((p) => p.id === payment.id);
      if (before && before.status !== payment.status) {
        if (payment.status === 'paid') landedId = payment.id;
        announce(`${statusWord[payment.status]}: ${payment.name}, ${payment.amount} ${payment.asset}`);
      }
    }
    data = next;
    draw();
  };

  const show = (id) => {
    const cameFrom = openId;
    openId = id;
    draw();
    const target = id ? '#panel-title' : `[data-key="block-${CSS.escape(cameFrom ?? '')}"]`;
    root.querySelector(target)?.focus({ preventScroll: !id });
    if (id) side.scrollIntoView({ block: 'nearest' });
  };

  const act = (work, label) => async (button) => {
    const payment = data.payments.find((p) => p.id === openId);
    const problem = root.querySelector('#panel-problem');
    problem.textContent = '';
    busy = true;
    try {
      await whileBusy(button, label, () => work(payment, me.wallet));
      await refresh();
      if (!signal.aborted) root.querySelector('#panel-title')?.focus();
    } catch (error) {
      problem.textContent = problemText(error);
    } finally {
      busy = false;
    }
  };

  draw();
  onActions(root, signal, {
    open: (button) => show(button.dataset.id),
    close: () => show(null),
    day: (button) => { day = button.dataset.day; draw(); },
    approve: act(api.approve, 'Check your wallet…'),
    cancel: act(api.cancel, 'Check your wallet…'),
    reconnect: () => api.signIn(),
  });
  root.addEventListener('keydown', (event) => { if (event.key === 'Escape' && openId && !busy) show(null); }, { signal });

  repeat(10_000, signal, async () => {
    if (busy) return;
    await refresh().catch(() => {}); // The next check runs in ten seconds.
  });
}
