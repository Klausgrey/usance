import '../styles/schedule.css';
import { api, isSample } from '../api/index.js';
import { problemText, rejectionText, statusWord } from '../lib/copy.js';
import { addDays, addMonths, dateKey, longDate, monthTitle, startOfMonth, startOfWeek, time, weekTitle } from '../lib/dates.js';
import { announce, onActions, repeat, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { isAmount } from '../lib/money.js';
import { ROW, calendar } from './calendar.js';
import { NEW, compose, firstTime, readForm, who, written } from './compose.js';
import { back, forward, plus } from './icons.js';
import { agenda, month, monthRange, smallMonth } from './month.js';
import { moneyLeft } from './money.js';
import { panel } from './panel.js';
import { FIELD_OF, personProblems, showProblems } from './person.js';
import { limitPanel, peoplePanel, peopleSaved, removePerson, walletPanel, walletStep } from './settings.js';

const rejectedTitle = ({ length }) => (length === 1 ? 'One event can’t be paid' : `${length} events can’t be paid`);

const change = (kind, label, about) => html`<button type="button" class="text-button" data-action="settings" data-kind="${kind}" data-key="${kind}" ${about && html`aria-label="${about}"`}>${label}</button>`;
const peopleList = (people) => people.map((p) => html`<li><button type="button" data-action="new" data-person="${p.id}" data-key="pay-${p.id}" aria-label="New payment to ${p.name}"><span>${p.name}</span>${plus}</button>
  <button type="button" class="text-button" data-action="ask-remove-person" data-id="${p.id}" data-key="leave-${p.id}" aria-label="Remove ${p.name}">Remove</button></li>`);

/** Before signing in. Google asks for its button to be used exactly as supplied, so this is their file. */
const signInPage = ({ config, problem }) => html`<div class="page-top page-in"><h1>Your calendar</h1>
  ${config.google ? html`<p>Sign in with Google to start. We make a calendar called “Payments” and only read that one. Your other calendars stay private.</p>
    <button type="button" class="google" data-action="google" data-key="google"><img src="/google-sign-in.svg" width="198" height="44" alt="Sign in with Google"></button>`
    : html`<p>Google sign in isn’t set up on this copy of Usance. You can still <a href="/">try it with test money</a>.</p>`}
  <p class="problem" role="alert">${problem}</p></div>`;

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
export async function schedule(root, { config, me: signedIn, updateMe, query, signal, navigate }) {
  let me = signedIn;
  const problem = query.has('problem') ? problemText({ code: query.get('problem') }) : ''; // Google sends people back with a code if it went wrong
  if (problem) window.history.replaceState(null, '', '/calendar');
  if (!me) {
    paint(root, signInPage({ config, problem }));
    onActions(root, signal, { google: () => api.signIn() });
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
  let draft = null; // { day, person, at, from } while a new payment is being written
  let settings = null; // 'people', 'wallet' or 'limit' while that panel is open
  let leaving = null; // the payment or person we are asking about removing
  let landedId = null;
  let busy = false;

  paint(root, html`
    ${problem && html`<div class="alert"><p>${problem}</p></div>`}
    ${me.google === 'reconnect' && html`<div class="alert"><p>Google stopped sharing your calendar with Usance. Payments you already approved are on hold until you reconnect.</p>
      <button type="button" class="button" data-action="reconnect">Reconnect Google</button></div>`}
    <div class="schedule workspace">
      <div class="side">
        <button type="button" class="button new-button" data-action="new" data-key="new">${plus}New payment</button>
        <div class="side-money"></div>
        <section class="side-people" aria-labelledby="people-title"><h2 id="people-title">People you pay</h2>
          <ul></ul>
          <button type="button" class="text-button" data-action="settings" data-kind="people" data-key="people">Add or remove people</button></section>
        <nav class="small" aria-label="Go to a week"></nav>
        <p class="side-account"><span>${me.email}</span> <button type="button" class="text-button" data-action="sign-out">Sign out</button></p>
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
    paint(root.querySelector('.side-money'), moneyLeft(data, me));
    paint(root.querySelector('.side-people ul'), peopleList(me.people));
    paint(root.querySelector('.small'), smallMonth({ date: small, shown: isWeek ? range : { from: 0, to: 0 } }));
    paint(grid, isWeek
      ? calendar({ start: range.from, payments: data.payments, day, selectedId: open?.id, landedId })
      : html`${month({ date: asked, payments: data.payments, selectedId: open?.id, newDay: draft?.day })}${agenda({ date: asked, payments: data.payments, selectedId: open?.id })}`);
    workspace.classList.toggle('workspace-open', Boolean(open || draft || settings));
    side.hidden = !open && !draft && !settings;
    if (draft) {
      // A half written payment is never drawn again, so nothing typed is lost.
      if (paint(side, compose(draft))) paint(side.querySelector('.who-slot'), who({ people: me.people, person: draft.person }));
      preview();
    } else if (settings === 'people' && me.people.some((p) => p.id === leaving)) {
      paint(side, removePerson(me.people.find((p) => p.id === leaving)));
    } else if (settings === 'people') {
      paint(side, peoplePanel);
      paint(side.querySelector('.people-saved'), peopleSaved(me.people));
    } else if (settings === 'limit') paint(side, limitPanel(me));
    else if (settings === 'wallet') paint(side, walletPanel({ me, ...data }));
    else paint(side, open ? panel(open, { isSample, isLeaving: leaving === open?.id, walletStep: walletStep({ me, ...data, needed: open.amount }) }) : '');
    paint(root.querySelector('.below'), rejectedEvents(data.rejected) ?? '');
    rejectedLink.hidden = !data.rejected.length;
    rejectedLink.textContent = rejectedTitle(data.rejected);
  };

  const preview = () => {
    const form = side.querySelector('#new-payment');
    if (form) paint(side.querySelector('.written'), written(readForm(form, me.people)));
  };

  let chosenBefore = null; // who was picked before "Add a person" was pressed
  const changeWho = (person, first) => {
    paint(side.querySelector('.who-slot'), who({ people: me.people, person }));
    preview();
    placePanel(true);
    side.querySelector(first).focus({ preventScroll: true });
  };

  const byKey = (key) => [...root.querySelectorAll(`[data-key="${CSS.escape(key ?? '')}"]`)].find((e) => e.getClientRects().length);
  const blockOf = (id) => byKey(`block-${id}`) ?? byKey(`row-${id}`);
  const opener = () => (draft ? byKey(draft.from) : settings ? byKey(settings) : blockOf(openId));
  const placePanel = (stay = false) => { if (openId || draft || settings) placeBeside(side, opener(), stay); };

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
  /** Opens a payment, a new one, one of the settings, or nothing. */
  const show = ({ id = null, writing = null, kind = null }) => {
    const before = opener();
    const key = before?.dataset.key;
    const isOpening = Boolean(id || writing || kind);
    if (isOpening && !openId && !draft && !settings) scrolledTo = window.scrollY;
    openId = id;
    draft = writing;
    settings = kind;
    leaving = null;
    paint(side, ''); // start clean, even if the same panel opens again
    draw();
    if (!isOpening) {
      // On a phone the panel replaces the calendar, so go back to where the calendar was.
      window.scrollTo(0, onPhone() ? scrolledTo : window.scrollY);
      byKey(key)?.focus({ preventScroll: true });
      return;
    }
    placePanel();
    const first = writing && side.querySelector(writing.person ? '#amount' : me.people.length ? '[type=radio]' : '#name');
    (first ?? root.querySelector('#panel-title'))?.focus({ preventScroll: true });
    if (onPhone()) window.scrollTo(0, 0);
    else side.scrollIntoView({ block: 'nearest' });
  };

  const write = ({ day: on = dateKey(new Date()), hour, person = me.people.length === 1 ? me.people[0].id : null, from }) => show({ writing: { day: on, at: firstTime(on, hour), person, from } });

  const act = (work, label) => async (button) => {
    const payment = data.payments.find((p) => p.id === openId);
    const problem = root.querySelector('#panel-problem');
    problem.textContent = '';
    problem.classList.remove('quiet');
    busy = true;
    try {
      await whileBusy(button, label, () => work(payment));
      await refresh();
      if (signal.aborted) return;
      placePanel(true);
      root.querySelector('#panel-title')?.focus({ preventScroll: true });
    } catch (error) {
      if (signal.aborted) return;
      const place = root.querySelector('#panel-problem');
      place.textContent = problemText(error);
      place.classList.toggle('quiet', error.code === 'connect_closed'); // closing the wallet is a choice, not a fault
      placePanel(true); // The panel just grew. Keep the reason on screen.
    } finally {
      busy = false;
    }
  };

  /** Asks about removing a payment or a person, or goes back to them when `id` is null. */
  const askToRemove = (id) => {
    leaving = id;
    draw();
    placePanel(true);
    side.querySelector(id ? '[data-key="keep"]' : '#panel-title').focus({ preventScroll: true });
  };

  const setMe = (next) => { me = next; updateMe(next); };

  draw();
  onActions(root, signal, {
    open: (button) => show({ id: button.dataset.id }),
    close: () => show({}),
    new: ({ dataset }) => write({ day: dataset.day, person: dataset.person, from: dataset.key }),
    'new-person': () => {
      chosenBefore = side.querySelector('.choices :checked')?.value ?? null;
      changeWho(NEW, '#name');
    },
    'saved-person': () => changeWho(chosenBefore, '.choices :checked, .choices input'),
    small: ({ dataset }) => { small = addMonths(small, Number(dataset.by)); draw(); },
    day: (button) => { day = button.dataset.day; draw(); },
    approve: act(api.approve, 'Check your wallet…'),
    cancel: act(api.cancel, 'Check your wallet…'),
    connect: act(async () => setMe(await api.connectWallet()), 'Check your wallet…'),
    fund: act(api.fundWallet, 'Getting test XLM…'),
    'add-usdc': act(api.addUsdc, 'Check your wallet…'),
    copy: async (button) => {
      await navigator.clipboard.writeText(me.wallet);
      button.textContent = 'Copied';
      announce('Address copied.');
    },
    settings: ({ dataset }) => show({ kind: dataset.kind }),
    'ask-remove-person': async ({ dataset }) => {
      const latest = await api.getMe().catch(() => null); // their payments may have changed since the page opened
      if (signal.aborted) return;
      if (latest) setMe(latest);
      if (settings !== 'people') show({ kind: 'people' });
      askToRemove(dataset.id);
    },
    'ask-remove': () => askToRemove(openId),
    keep: () => askToRemove(null),
    remove: (button) => act(async () => {
      setMe(await api.removePerson(button.dataset.id));
      leaving = null;
      announce('Removed.');
    }, 'Removing…')(button),
    'remove-payment': async (button) => {
      const id = openId;
      await act((payment) => api.removePayment(payment.id), 'Removing…')(button);
      if (signal.aborted || data.payments.some((p) => p.id === id)) return;
      show({});
      byKey('new')?.focus({ preventScroll: true });
      announce('Removed from your calendar.');
    },
    'sign-out': async () => { await api.signOut(); setMe(null); navigate('/'); },
    reconnect: () => api.signIn(),
    rejected: () => {
      const title = root.querySelector('#rejected-title');
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: 'center' });
    },
  });

  const isPassed = (form) => showProblems(form, problemsOf(form));
  const problemsOf = (form) => {
    if (form.id === 'new-payment') return readForm(form, me.people).problems;
    if (form.id === 'person') return personProblems({ name: form.elements.name.value.trim(), address: form.elements.address.value.trim() });
    return { amount: isAmount(form.elements.amount.value.trim()) ? '' : 'Write an amount above zero.' };
  };

  /** Saves the person if they are new, then writes the event. */
  const addPayment = async (form) => {
    const { chosen, isNew, amount, dueAt } = readForm(form, me.people);
    let personId = chosen.id;
    if (isNew) {
      const known = new Set(me.people.map((p) => p.id));
      setMe(await api.addPerson(chosen));
      personId = me.people.find((p) => !known.has(p.id)).id;
      // They are saved now, so if the next part fails the form keeps them chosen.
      paint(side.querySelector('.who-slot'), who({ people: me.people, person: personId }));
    }
    const made = await api.addPayment({ personId, amount, dueAt: dueAt.toISOString() });
    if (signal.aborted) return;
    announce(`${made.name}, ${made.amount} USDC is in your calendar.`);
    const due = new Date(made.dueAt);
    if (due < range.from || due >= range.to) return navigate(`/calendar?${view}date=${dateKey(due)}&open=${made.id}`);
    data.payments.push(made);
    show({ id: made.id });
    refresh().catch(() => {});
  };

  const submits = {
    'new-payment': ['Adding…', addPayment],
    person: ['Saving…', async (form) => {
      setMe(await api.addPerson({ name: form.elements.name.value.trim(), address: form.elements.address.value.trim() }));
      form.reset();
      draw();
      placePanel(true);
      announce('Saved.');
      form.elements.name.focus();
    }],
    limit: ['Saving…', async (form) => {
      setMe(await api.saveLimit(form.elements.amount.value.trim()));
      await refresh();
      show({});
    }],
  };

  root.addEventListener('input', ({ target }) => {
    if (!target.form) return;
    if (target.form.querySelector('[aria-invalid="true"]')) isPassed(target.form);
    preview();
    if (target.name === 'person') placePanel(true);
  }, { signal });
  root.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('.button');
    if (busy || button.getAttribute('aria-disabled') === 'true') return;
    form.querySelector('#panel-problem').textContent = '';
    if (!isPassed(form)) {
      placePanel(true);
      return form.querySelector('[aria-invalid="true"]').focus();
    }
    const [label, work] = submits[form.id];
    busy = true;
    try {
      await whileBusy(button, label, () => work(form));
    } catch (error) {
      if (signal.aborted) return;
      const field = FIELD_OF[error.code];
      const input = field && form.querySelector(`#${field}`);
      if (input) {
        showProblems(form, { [field]: problemText(error) });
        input.focus();
      } else form.querySelector('#panel-problem').textContent = problemText(error);
      placePanel(true);
    } finally {
      busy = false;
    }
  }, { signal });

  root.addEventListener('keydown', (event) => { if (event.key === 'Escape' && (openId || draft || settings) && !busy) show({}); }, { signal });

  // Pressing the empty calendar puts the panel away, as it does in Google Calendar. In the week it writes a payment at that hour.
  grid.addEventListener('click', (event) => {
    if (busy || event.target.closest('button, a')) return;
    if (openId || draft || settings) return show({});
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
