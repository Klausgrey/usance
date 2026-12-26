import '../styles/schedule.css';
import { api, isSample } from '../api/index.js';
import { problemText, rejectionText, statusWord } from '../lib/copy.js';
import { addDays, addMonths, dateKey, longDate, monthTitle, startOfMonth, startOfWeek, time, weekTitle } from '../lib/dates.js';
import { announce, onActions, repeat, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { remaining, showAmount } from '../lib/money.js';
import { ROW, calendar } from './calendar.js';
import { compose, firstTime, readForm, written } from './compose.js';
import { back, forward, plus } from './icons.js';
import { agenda, month, monthRange, smallMonth } from './month.js';
import { panel } from './panel.js';

const rejectedTitle = ({ length }) => (length === 1 ? 'One event can’t be paid' : `${length} events can’t be paid`);

/** Balance and what is left of the weekly limit. */
function money({ balance, limit }) {
  return html`<div><dt>Balance</dt><dd>${balance === null ? html`<a href="/setup">Connect a wallet</a>` : html`<strong>${showAmount(balance)}</strong> USDC`}</dd></div>
    <div><dt>Left this week</dt><dd>${limit.weekly ? html`<strong>${showAmount(remaining(limit.weekly, limit.used))}</strong> of ${showAmount(limit.weekly)} USDC` : html`<a href="/setup">Set a weekly limit</a>`}</dd></div>`;
}

/** Drawn as an outline, because it never became a payment. */
function rejectedEvents(rejected) {
  if (!rejected.length) return null;
  return html`<section class="rejected"><h2 id="rejected-title" tabindex="-1">${rejectedTitle(rejected)}</h2>
    <ul>${rejected.map((event) => html`<li><div class="rejected-event"><strong>${event.title}</strong><span>${longDate(event.startsAt)}${event.reason.code !== 'all_day' && `, ${time(event.startsAt)}`}</span></div>
      <p>${rejectionText(event.reason)}</p></li>`)}</ul></section>`;
}

const onPhone = () => window.matchMedia('(max-width: 859px)').matches;
const EDGE = 12; // space kept between the open payment, its block and the window

/** Puts the panel next to what opened it, on the side with room, and makes it grow from there. `stay` keeps its height on the page if it still fits. */
function placeBeside(side, target, stay) {
  if (!target || getComputedStyle(side).position !== 'absolute') return;
  const area = side.parentElement.getBoundingClientRect();
  const from = target.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = side;
  const fitsRight = from.right + EDGE + width + EDGE <= area.right;
  const left = fitsRight ? from.right + EDGE : Math.max(area.left + EDGE, from.left - EDGE - width);
  const wanted = stay ? side.getBoundingClientRect().top : from.top;
  const top = Math.max(EDGE, area.top, Math.min(wanted, window.innerHeight - height - EDGE));
  side.style.left = `${left - area.left}px`;
  side.style.top = `${top - area.top}px`;
  side.style.transformOrigin = `${fitsRight ? 'left' : 'right'} ${from.top + Math.min(from.height / 2, 40) - top}px`;
}

/** The main screen: payments by month or week, a side panel, and one floating panel for a new or an open payment. */
export async function schedule(root, { me, query, signal, navigate }) {
  if (!me) {
    paint(root, html`<div class="page-top"><h1>Your calendar</h1><p>Connect Google first. Then you can write payments here or in Google Calendar.</p>
      <p><a class="button" href="/setup">Go to setup</a></p></div>`);
    return;
  }

  const asked = /^\d{4}-\d{2}-\d{2}$/.test(query.get('date')) ? new Date(`${query.get('date')}T12:00`) : new Date();
  if (Number.isNaN(asked.getTime())) return navigate('/calendar');
  const isWeek = query.get('view') === 'week';
  const range = isWeek ? { from: startOfWeek(asked), to: addDays(startOfWeek(asked), 7) } : monthRange(asked);
  const today = new Date();
  const hasToday = isWeek ? today >= range.from && today < range.to : startOfMonth(today).getTime() === startOfMonth(asked).getTime();
  const view = isWeek ? 'view=week&' : '';
  const step = (by) => `/calendar?${view}date=${dateKey(isWeek ? addDays(range.from, 7 * by) : addMonths(asked, by))}`;

  let data = await api.getCalendar(range.from, range.to);
  if (signal.aborted) return;
  let day = dateKey(asked);
  let small = startOfMonth(asked);
  let openId = null;
  let draft = null; // { person, at, from } while a new payment is being written
  let landedId = null;
  let busy = false;

  paint(root, html`
    ${me.google === 'reconnect' && html`<div class="alert"><p>Google stopped sharing your calendar with Usance. Payments you already approved are on hold until you reconnect.</p>
      <button type="button" class="button" data-action="reconnect">Reconnect Google</button></div>`}
    <div class="schedule workspace">
      <div class="side">
        <button type="button" class="button new-button" data-action="new" data-key="new">${plus}New payment</button>
        <nav class="small" aria-label="Go to a week"></nav>
        <section class="side-people" aria-labelledby="people-title"><h2 id="people-title">People you pay</h2>
          <ul>${me.people.map((p) => html`<li><button type="button" data-action="new" data-person="${p.id}" data-key="pay-${p.id}" aria-label="New payment to ${p.name}"><span>${p.name}</span>${plus}</button></li>`)}</ul>
          <a href="/setup">Add a person</a></section>
        <dl class="side-money"></dl>
      </div>
      <div class="window">
        <div class="toolbar">
          <h1 class="toolbar-title">${isWeek ? weekTitle(range.from) : monthTitle(asked)}</h1>
          <nav class="week-nav" aria-label="Dates">
            <a class="today-link" href="/calendar${isWeek && '?view=week'}" ${hasToday && html`aria-current="date"`}>Today</a>
            <a class="step-link" href="${step(-1)}" aria-label="Earlier ${isWeek ? 'week' : 'month'}">${back}</a>
            <a class="step-link" href="${step(1)}" aria-label="Later ${isWeek ? 'week' : 'month'}">${forward}</a>
          </nav>
          <button type="button" class="text-button rejected-link" data-action="rejected" hidden></button>
          <nav class="views" aria-label="View">
            <a href="/calendar?date=${dateKey(asked)}" ${!isWeek && html`aria-current="page"`}>Month</a>
            <a href="/calendar?view=week&date=${dateKey(isWeek || !hasToday ? asked : today)}" ${isWeek && html`aria-current="page"`}>Week</a>
          </nav>
        </div>
        <div class="workspace-week"></div>
      </div>
      <aside class="panel" aria-labelledby="panel-title" hidden></aside>
    </div>
    <div class="below"></div>`);
  const grid = root.querySelector('.workspace-week');
  const side = root.querySelector('.panel');
  const workspace = root.querySelector('.workspace');
  const rejectedLink = root.querySelector('.rejected-link');

  const draw = () => {
    const open = data.payments.find((p) => p.id === openId);
    paint(root.querySelector('.side-money'), money(data));
    paint(root.querySelector('.small'), smallMonth({ date: small, shown: isWeek ? range : { from: 0, to: 0 } }));
    paint(grid, isWeek
      ? calendar({ start: range.from, payments: data.payments, day, selectedId: open?.id, landedId })
      : html`${month({ date: asked, payments: data.payments, selectedId: open?.id, newDay: draft?.day })}${agenda({ date: asked, payments: data.payments, selectedId: open?.id })}`);
    workspace.classList.toggle('workspace-open', Boolean(open || draft));
    side.hidden = !open && !draft;
    // A half written payment is never drawn again, so nothing typed is lost.
    if (draft) { if (paint(side, compose({ people: me.people, ...draft }))) preview(); } else paint(side, open ? panel(open, { isSample, noWallet: !me.wallet }) : '');
    paint(root.querySelector('.below'), rejectedEvents(data.rejected) ?? '');
    rejectedLink.hidden = !data.rejected.length;
    rejectedLink.textContent = rejectedTitle(data.rejected);
  };

  const preview = () => {
    const form = side.querySelector('form');
    if (form) paint(side.querySelector('.written'), written(readForm(form, me.people)));
  };

  const byKey = (key) => [...root.querySelectorAll(`[data-key="${CSS.escape(key ?? '')}"]`)].find((e) => e.offsetParent);
  const blockOf = (id) => byKey(`block-${id}`) ?? byKey(`row-${id}`);
  const opener = () => (draft ? byKey(draft.from) : blockOf(openId));
  const placePanel = (stay = false) => { if (openId || draft) placeBeside(side, opener(), stay); };

  const refresh = async () => {
    const next = await api.getCalendar(range.from, range.to);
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
  /** Opens a payment, a new one, or nothing. */
  const show = ({ id = null, writing = null }) => {
    const before = opener();
    const key = before?.dataset.key;
    if ((id || writing) && !openId && !draft) scrolledTo = window.scrollY;
    openId = id;
    draft = writing;
    draw();
    if (!id && !writing) {
      // On a phone the panel replaces the calendar, so go back to where the calendar was.
      window.scrollTo(0, onPhone() ? scrolledTo : window.scrollY);
      byKey(key)?.focus({ preventScroll: true });
      return;
    }
    placePanel();
    const first = writing && side.querySelector(writing.person ? '#amount' : 'input');
    (first ?? root.querySelector('#panel-title'))?.focus({ preventScroll: true });
    if (onPhone()) window.scrollTo(0, 0);
    else side.scrollIntoView({ block: 'nearest' });
  };

  const write = ({ day: on = dateKey(new Date()), hour, person = me.people.length === 1 ? me.people[0].id : null, from }) => show({ writing: { day: on, at: firstTime(on, hour), person, from } });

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
    open: (button) => show({ id: button.dataset.id }),
    close: () => show({}),
    new: ({ dataset }) => write({ day: dataset.day, person: dataset.person, from: dataset.key }),
    small: ({ dataset }) => { small = addMonths(small, Number(dataset.by)); draw(); },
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

  const showProblems = (form, problems) => {
    for (const [name, text] of Object.entries(problems)) {
      form.querySelector(`#${name}-problem`).textContent = text;
      for (const input of form.querySelectorAll({ person: '[name=person]', amount: '#amount', when: '#day, #time' }[name])) input.setAttribute('aria-invalid', text ? 'true' : 'false');
    }
  };
  root.addEventListener('input', ({ target }) => {
    if (!target.form || target.form.id !== 'new-payment') return;
    if (target.form.querySelector('[aria-invalid="true"]')) showProblems(target.form, readForm(target.form, me.people).problems);
    preview();
  }, { signal });
  root.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('.button');
    if (busy || button.getAttribute('aria-disabled') === 'true') return;
    const wanted = readForm(form, me.people);
    const problem = form.querySelector('#panel-problem');
    problem.textContent = '';
    showProblems(form, wanted.problems);
    if (!wanted.isReady) {
      placePanel(true);
      return form.querySelector('[aria-invalid="true"]').focus();
    }
    busy = true;
    try {
      const made = await whileBusy(button, 'Adding…', () => api.addPayment({ personId: wanted.who.id, amount: wanted.amount, dueAt: wanted.dueAt.toISOString() }));
      if (signal.aborted) return;
      announce(`${made.name}, ${made.amount} USDC is in your calendar.`);
      const due = new Date(made.dueAt);
      if (due < range.from || due >= range.to) return navigate(`/calendar?${view}date=${dateKey(due)}&open=${made.id}`);
      data.payments.push(made);
      show({ id: made.id });
      refresh().catch(() => {});
    } catch (error) {
      if (signal.aborted) return;
      problem.textContent = problemText(error);
      placePanel(true);
    } finally {
      busy = false;
    }
  }, { signal });

  root.addEventListener('keydown', (event) => { if (event.key === 'Escape' && (openId || draft) && !busy) show({}); }, { signal });

  // Pressing the empty calendar puts the panel away, as it does in Google Calendar. In the week it writes a payment at that hour.
  grid.addEventListener('click', (event) => {
    if (busy || event.target.closest('button, a')) return;
    if (openId || draft) return show({});
    const column = event.target.closest('.day');
    if (!column) return;
    const hour = Number(grid.querySelector('.week-body').dataset.first) + Math.floor((event.clientY - column.getBoundingClientRect().top) / ROW);
    if (new Date(`${column.dataset.day}T23:59`) > Date.now()) write({ day: column.dataset.day, hour, from: `column-${column.dataset.day}` });
  }, { signal });
  window.addEventListener('resize', () => placePanel(), { signal });
  if (query.has('open') || query.has('pay')) window.scrollTo(0, 0); // the panel is placed by what is in sight
  if (data.payments.some((p) => p.id === query.get('open'))) show({ id: query.get('open') });
  else if (query.has('pay')) {
    const person = me.people.find((p) => p.id === query.get('pay'))?.id;
    write({ person, from: person ? `pay-${person}` : 'new' });
  }

  repeat(10_000, signal, async () => {
    if (busy) return;
    await refresh().catch(() => {}); // The next check runs in ten seconds.
  });
}
