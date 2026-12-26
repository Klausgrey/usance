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

const rejectedTitle = ({ length }) => (length === 1 ? 'One event can’t be paid' : `${length} events can’t be paid`);

function summary({ balance, limit, rejected }) {
  return html`
    ${rejected.length > 0 && html`<button type="button" class="text-button" data-action="rejected" data-key="rejected">${rejectedTitle(rejected)}</button>`}
    ${balance === null ? 'Connect a wallet to see your balance.' : html`<span>Balance <strong>${showAmount(balance)} USDC</strong></span>`}
    ${limit.weekly
      ? html`<span>Left this week <strong>${showAmount(remaining(limit.weekly, limit.used))} of ${showAmount(limit.weekly)} USDC</strong></span>`
      : html`<span><a href="/setup">Set a weekly limit</a> to catch typing mistakes.</span>`}`;
}

/** Drawn as an outline, because it never became a payment. */
function rejectedEvents(rejected) {
  if (!rejected.length) return null;
  return html`<section class="rejected"><h2 id="rejected-title" tabindex="-1">${rejectedTitle(rejected)}</h2>
    <ul>${rejected.map((event) => html`<li><div class="rejected-event"><strong>${event.title}</strong><span>${longDate(event.startsAt)}${event.reason.code !== 'all_day' && `, ${time(event.startsAt)}`}</span></div>
      <p>${rejectionText(event.reason)}</p></li>`)}</ul></section>`;
}

function emptyWeek() {
  return html`<section class="empty"><div><h2>Nothing to pay this week</h2>
    <p>Open your “Payments” calendar and add an event called <mark>Pay Bola 20 USDC</mark> at the time you want. It shows up here within a minute.</p></div>
    <a class="button" href="${calendarUrl}" target="_blank" rel="noopener">Open Google Calendar</a></section>`;
}

const onPhone = () => window.matchMedia('(max-width: 859px)').matches;
const EDGE = 12; // space kept between the open payment, its block and the window

/** Puts the open payment next to its block, on the side with room, and makes it grow from there. `stay` keeps its height on the page if it still fits. */
function placeBeside(side, block, stay) {
  if (!block || getComputedStyle(side).position !== 'absolute') return;
  const area = side.parentElement.getBoundingClientRect();
  const from = block.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = side;
  const fitsRight = from.right + EDGE + width + EDGE <= area.right;
  const left = fitsRight ? from.right + EDGE : Math.max(area.left + EDGE, from.left - EDGE - width);
  const wanted = stay ? side.getBoundingClientRect().top : from.top;
  const top = Math.max(EDGE, area.top, Math.min(wanted, window.innerHeight - height - EDGE));
  side.style.left = `${left - area.left}px`;
  side.style.top = `${top - area.top}px`;
  side.style.transformOrigin = `${fitsRight ? 'left' : 'right'} ${from.top + from.height / 2 - top}px`;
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
          <a class="today-link" href="/week" ${isThisWeek && html`aria-current="page"`}>Today</a>
          <a class="step-link" href="/week?from=${dateKey(addDays(start, -7))}" aria-label="Earlier week">${back}</a>
          <a class="step-link" href="/week?from=${dateKey(addDays(start, 7))}" aria-label="Later week">${forward}</a>
        </nav>
        <h1 class="toolbar-title">${weekTitle(start)}</h1>
        <p class="summary"></p>
      </div>
      <div class="above"></div>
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
    paint(root.querySelector('.above'), data.payments.length === 0 ? emptyWeek() : '');
    paint(root.querySelector('.below'), rejectedEvents(data.rejected) ?? '');
  };

  const blockOf = (id) => root.querySelector(`[data-key="block-${CSS.escape(id ?? '')}"]`);
  const placePanel = (stay = false) => { if (openId) placeBeside(side, blockOf(openId), stay); };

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

  let scrolledTo = 0;
  const show = (id) => {
    const cameFrom = openId;
    if (id && !cameFrom) scrolledTo = window.scrollY;
    openId = id;
    draw();
    if (!id) {
      // On a phone the open payment replaces the week, so go back to where the week was.
      window.scrollTo(0, onPhone() ? scrolledTo : window.scrollY);
      blockOf(cameFrom)?.focus({ preventScroll: true });
      return;
    }
    placePanel();
    root.querySelector('#panel-title')?.focus({ preventScroll: true });
    side.scrollIntoView({ block: onPhone() ? 'start' : 'nearest' });
  };

  const act = (work, label) => async (button) => {
    const payment = data.payments.find((p) => p.id === openId);
    const problem = root.querySelector('#panel-problem');
    problem.textContent = '';
    busy = true;
    try {
      await whileBusy(button, label, () => work(payment));
      await refresh();
      if (signal.aborted) return;
      placePanel(true);
      root.querySelector('#panel-title')?.focus({ preventScroll: true });
    } catch (error) {
      problem.textContent = problemText(error);
      placePanel(true); // The panel just grew. Keep the reason on screen.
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
    rejected: () => {
      const title = root.querySelector('#rejected-title');
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: 'center' });
    },
  });
  root.addEventListener('keydown', (event) => { if (event.key === 'Escape' && openId && !busy) show(null); }, { signal });

  // Pressing the empty calendar puts the open payment away, as it does in Google Calendar.
  grid.addEventListener('click', (event) => { if (openId && !busy && !event.target.closest('button')) show(null); }, { signal });
  window.addEventListener('resize', () => placePanel(), { signal });

  repeat(10_000, signal, async () => {
    if (busy) return;
    await refresh().catch(() => {}); // The next check runs in ten seconds.
  });
}
