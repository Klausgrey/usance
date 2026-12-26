import '../styles/schedule.css';
import '../styles/demo.css';
import { api, isSample } from '../api/index.js';
import { CHECKING, problemText, reasonText, statusWord } from '../lib/copy.js';
import { addDays, addMonths, dateKey, longDate, startOfMonth, time } from '../lib/dates.js';
import { announce, onActions, repeat, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { isAmount, remaining, showAmount, toUnits } from '../lib/money.js';
import { calm, scatter, spring } from '../lib/motion.js';
import { calendar } from './calendar.js';
import { firstTime, whenFields, whenProblem } from './compose.js';
import { closeGuide, drawGuide } from './guide.js';
import { cross, plus, tick } from './icons.js';
import { agenda, month, smallMonth } from './month.js';
import { closeButton, details, goesOut, money, proof } from './panel.js';
import { FIELD_OF, noteField, showProblems } from './person.js';
import { onPhone, placeBeside, readView, toolbar } from './workspace.js';

const FINAL = ['paid', 'not_paid', 'missed', 'cancelled'];
const FAILED = ['not_paid', 'missed'];
const WAIT_MS = 20_000; // the server makes a visitor's payment due 20 seconds after they approve it
const TRY_MS = 7000; // what an early try or a cancel needs to reach Stellar before the payment is due
const DAYS_AHEAD = 30; // how far ahead the server lets a visitor pay
const MOST = '0.5'; // the largest amount the server lets a visitor pay

/** A real testnet payment that was sent before its time, and refused by the contract. */
const REFUSED = explorerUrl('66ccdc9e2c1d63736d25d4482803c85648aeafccb9129d390654e7cdd9a2c4b9');

const link = (url, label, key) => html`<a href="${url}" target="_blank" rel="noopener" data-key="${key}">${label}</a>`;
const seeOnStellar = (hash, label, key) => explorerUrl(hash) && html`<p>${link(explorerUrl(hash), label, key)}</p>`;
const plainButton = (action, label, isBusy) => html`<p><button type="button" class="button button-plain" data-action="${action}" data-key="${action}" ${isBusy && html`aria-disabled="true"`}>${label}</button></p>`;

/** `later` is the time suggested to someone who picks one. */
const form = (asset, later) => html`${closeButton}
  <h2 id="panel-title" tabindex="-1" data-key="panel-title">New payment</h2>
  <form id="demo-payment" novalidate>
    <div class="field"><label for="name">Who</label>
      <input id="name" name="name" autocomplete="off" maxlength="40" value="Bola" aria-describedby="name-problem">
      <p class="problem" id="name-problem"></p></div>
    <div class="field"><label for="amount">How much</label>
      <div class="with-unit"><input id="amount" name="amount" inputmode="decimal" autocomplete="off" maxlength="9" value="0.10" aria-describedby="amount-help amount-problem"><span>${asset}</span></div>
      <p class="quiet" id="amount-help">Up to ${MOST}. It’s test money, from our test wallet to a second one of ours.</p>
      <p class="problem" id="amount-problem"></p></div>
    ${noteField('Poster design')}
    <div class="field" role="group" aria-labelledby="pay-title"><span class="field-title" id="pay-title">When</span>
      <div class="choices"><label><input type="radio" name="pay" value="soon" checked><span>In 20 seconds</span></label>
        <label><input type="radio" name="pay" value="later"><span>Pick a time</span></label></div></div>
    ${whenFields(later, addDays(new Date(), DAYS_AHEAD))}
    <p class="written">${whenPaid({ pay: 'soon' })}</p>
    <button class="button">Add to calendar</button>
    <p class="problem" id="panel-problem" role="alert"></p></form>`;

/** What was picked in the form, or nothing if it goes out right after the approval. */
const pickedTime = ({ pay, day, time: at }) => (pay === 'later' ? new Date(`${day}T${at}`) : null);

function laterProblem(dueAt) {
  return whenProblem(dueAt) || (dueAt > addDays(new Date(), DAYS_AHEAD) ? problemText({ code: 'demo_too_far' }) : '');
}

/** Says when it will be paid, under the form. */
function whenPaid(typed) {
  const dueAt = pickedTime(typed);
  if (!dueAt) return 'It goes out 20 seconds after you approve it.';
  return laterProblem(dueAt) ? 'It goes out at the time you pick, once you approve it.' : `It goes out on ${longDate(dueAt)} at ${time(dueAt)}, once you approve it.`;
}

const problemsOf = ({ name, amount, ...typed }) => ({
  when: pickedTime(typed) ? laterProblem(pickedTime(typed)) : '',
  name: name ? '' : 'Write a name.',
  amount: isAmount(amount) && toUnits(amount) <= toUnits(MOST) ? '' : `Write an amount above zero, up to ${MOST}.`,
});

/** Due within the wait that a visitor sits through. */
const isSoon = ({ dueAt }) => new Date(dueAt) - Date.now() <= WAIT_MS;

/** Where the visitor's payment is: 1 approve, 2 wait or cancelled, 3 the end. Writing it was 0. */
function position({ status }) {
  if (status === 'planned') return 1;
  if (status === 'cancelled') return 2;
  return FINAL.includes(status) ? 3 : 2;
}

/** The contract refuses to pay early. Pressing the button proves it, while there is still time to. */
function tryEarly(payment, trying) {
  if (payment.tries.early) return html`<p><strong>Refused.</strong> The contract said it’s too early, so no money moved.</p>
    ${seeOnStellar(payment.tries.early, 'See the refused try on Stellar Expert', 'early-proof')}`;
  if (trying === 'early') return plainButton('early', 'Asking the contract…', true);
  if (payment.status === 'approved' && new Date(payment.dueAt) - Date.now() > TRY_MS) return plainButton('early', 'Try to pay it early');
  return !isSample && html`<p class="quiet">Too close to its time to try it early now. ${link(REFUSED, 'See one we tried early', 'refused')}.</p>`;
}

/** Paid or cancelled, it's gone from the contract, so it can't be paid now. */
function tryAgain(payment, trying) {
  const isPaid = payment.status === 'paid';
  if (payment.tries.again) return html`<p><strong>Refused.</strong> ${isPaid ? 'The contract pays each payment once, so no more money moved.' : 'The approval is gone, so the contract has nothing to pay.'}</p>
    ${seeOnStellar(payment.tries.again, isPaid ? 'See the refused second try' : 'See the refused try', 'again-proof')}`;
  return trying === 'again' ? plainButton('twice', 'Asking the contract…', true) : plainButton('twice', isPaid ? 'Try to pay it twice' : 'Try to pay it anyway');
}

/** An approval can be taken back until the payment goes out. */
const cancelIt = (payment, trying) => !trying && new Date(payment.dueAt) - Date.now() > TRY_MS && plainButton('cancel', 'Cancel this payment');

/** What is happening at the current step, with the one thing to press if there is one. */
function now(payment, trying) {
  switch (payment.status) {
    case 'planned':
      return html`<p>This lets the contract pay ${payment.name} ${money(payment)}, once, and not before ${payment.quick ? 'its time. We make it due 20 seconds after you approve, so you don’t wait long' : `${longDate(payment.dueAt)} at ${time(payment.dueAt)}`}.</p>
        <p><button type="button" class="button" data-action="approve" data-key="approve">Approve ${money(payment)}</button></p>`;
    case 'approved':
      if (trying === 'cancel') return plainButton('cancel', 'Cancelling…', true);
      return html`<p class="countdown"><span data-countdown="${payment.dueAt}">${goesOut(payment.dueAt)}</span></p>
        ${isSoon(payment) ? html`<div class="wait"><i data-fill></i></div>` : html`<p>It goes out by itself, even if you close this page. To see it again, come back to this page’s address.</p>`}${tryEarly(payment, trying)}${cancelIt(payment, trying)}`;
    case 'sending':
      return html`<p>${payment.unsure ? CHECKING : 'It’s on its way. This takes a few seconds.'}</p>${(payment.tries.early || trying === 'early') && tryEarly(payment, trying)}`;
    case 'paid':
      return html`<p>${payment.name} received ${money(payment)} at ${time(payment.paidAt)}.</p>${proof(payment, isSample)}${tryAgain(payment, trying)}`;
    case 'cancelled':
      return html`<p>The contract deleted the approval. ${payment.name} gets nothing, and no money left the wallet.</p>
        ${seeOnStellar(payment.cancelHash, 'See the cancellation on Stellar Expert', 'cancel-proof')}${tryAgain(payment, trying)}`;
    default:
      return html`<p>${why(payment)}</p>`;
  }
}

/** The reasons are written for the wallet's owner. Here the wallet is ours. */
const why = ({ reason }) => reasonText(reason?.balance ? { ...reason, balance: cut(reason.balance) } : reason).replace(/^(Not paid|Missed)\. /, '').replace('Your balance is', 'The test wallet had').replaceAll('your account', 'it');

/** Write, approve, wait, paid, one under the other. The step you are on says what to do. */
function steps(payment, trying) {
  const at = position(payment);
  const failed = FAILED.includes(payment.status);
  const isCancelled = payment.status === 'cancelled';
  const labels = isCancelled ? ['Write it', 'Approve it', 'Cancel it'] : ['Write it', 'Approve it', 'Wait for its time', failed ? statusWord[payment.status] : 'Paid'];
  return html`<ol class="track">${labels.map((label, i) => {
    const isDone = (i < at && payment.status !== 'missed') || (i === 3 && at === 3 && !failed) || isCancelled;
    const icon = isDone ? html`${tick}<span class="sr-only">Done:</span>` : failed && i === 3 && cross;
    return html`<li class="${isDone && 'track-done'}${failed && i === 3 && ' track-failed'}" ${i === at && html`aria-current="step"`}>
      <span class="track-mark">${icon}</span><h3>${label}</h3>${i === at && html`<div class="track-now">${now(payment, trying)}</div>`}
      ${i === (isCancelled ? 1 : 2) && FINAL.includes(payment.status) && payment.tries.early && html`<div class="track-now">${seeOnStellar(payment.tries.early, 'See the refused early try', 'early-proof')}</div>`}</li>`;
  })}</ol>`;
}

/** One of the payments that were here before the visitor. */
function example(payment) {
  const approval = seeOnStellar(payment.approvalHash, 'See the approval on Stellar Expert', 'approval');
  switch (payment.status) {
    case 'planned':
      return html`<p>We left this one without an approval on purpose. If nobody approves it, nothing is paid and it turns to Missed.</p>`;
    case 'approved':
      return html`<p class="countdown"><span data-countdown="${payment.dueAt}">${goesOut(payment.dueAt)}</span></p>
        <p>It’s already approved, so it goes out by itself when its time comes.</p>${approval}`;
    case 'sending':
      return html`<p>${payment.unsure ? CHECKING : 'It’s on its way. This takes a few seconds.'}</p>`;
    case 'paid':
      return proof(payment, isSample);
    case 'not_paid':
      return html`<p>${why(payment)}</p>
        ${payment.reason?.code === 'low_balance' && html`<p>We asked for more than the wallet holds, to show this. Our server checks first, so no payment was sent.</p>`}${approval}`;
    default:
      return html`<p>${why(payment)}</p>`;
  }
}

/** Fees leave long numbers in an XLM balance. Two decimals are enough here, never rounded up. */
const cut = (amount) => amount.replace(/(\.\d\d)\d+$/, '$1');
const short = (amount) => showAmount(cut(amount));

const wallet = ({ balance, promised }, asset) => html`<section class="money-now"><div class="money-top"><h2>Our test wallet</h2></div>
  <p class="balance" style="--digits: ${short(balance).length}"><strong>${short(balance)}</strong> ${asset}</p>
  <dl><div><dt>In approved payments</dt><dd>${short(promised)}</dd></div>
    <div><dt>Free to spend</dt><dd>${short(remaining(balance, promised))}</dd></div></dl></section>`;

/**
 * The judge demo: the same calendar as a signed in user's, full of payments from our own test wallet.
 * A visitor writes one more, approves it, and watches it go out. Their payment's id is in the address.
 */
export async function demo(root, { config, params, query, signal, navigate }) {
  const path = window.location.pathname;
  let shown = readView(query);
  if (!shown) return navigate(path);
  const { available, reason, asset = 'XLM' } = config.demo;

  let data = await api.getDemoCalendar(shown.range.from, shown.range.to, params.id);
  // Coming back to a payment that is due in another month: show it there.
  if (data.payment && !query.has('date') && !data.payments.some((p) => p.id === params.id)) {
    const there = new URLSearchParams({ view: query.get('view') ?? '', date: dateKey(data.payment.dueAt) });
    shown = readView(there);
    data = await api.getDemoCalendar(shown.range.from, shown.range.to, params.id);
  }
  if (signal.aborted) return;
  const { asked, isWeek, range } = shown;
  const later = firstTime(dateKey(addDays(new Date(), 1)));
  let day = dateKey(asked);
  let small = startOfMonth(asked);
  let openId = null;
  let isWriting = false;
  let trying = null; // 'early', 'again' or 'cancel' while the contract is being asked
  let landedId = null;
  let busy = false;

  paint(root, html`<div class="demo-top">
    <section class="guide" aria-label="Guide" hidden></section>
    <p class="demo-note"><strong>${isSample ? 'Sample data.' : 'Real payments, test money.'}</strong> ${isSample
      ? 'Nothing here is sent.'
      : 'This is our own test wallet on Stellar’s test network. The names are made up, and some payments fail on purpose. With your own wallet, we never see your key.'}</p></div>
    <div class="schedule workspace">
      <div class="side">
        ${available
          ? html`<button type="button" class="button new-button" data-action="new" data-key="new">${plus}New payment</button>`
          : html`<p class="demo-closed">${problemText(reason)}</p>`}
        <div class="side-money"></div>
        <nav class="small" aria-label="Go to a week"></nav>
      </div>
      <div class="window">${toolbar(shown, path, null, `${path}?${isWeek ? 'view=week&' : ''}date=${dateKey(new Date())}`)}<div class="workspace-week"></div></div>
      <aside class="panel" aria-labelledby="panel-title" hidden></aside>
      <div class="bits" aria-hidden="true"></div>
    </div>`);
  const grid = root.querySelector('.workspace-week');
  const side = root.querySelector('.panel');
  const workspace = root.querySelector('.workspace');

  const mine = () => data.payment;
  const byKey = (key) => [...root.querySelectorAll(`[data-key="${CSS.escape(key)}"]`)].find((e) => e.getClientRects().length);
  const blockOf = (id) => byKey(`block-${id}`) ?? byKey(`row-${id}`);
  const opener = () => (isWriting ? byKey('new') : openId && blockOf(openId));
  const placePanel = (stay = false) => placeBeside(side, opener(), stay);

  /** The wait fills with blue at the speed of the clock. It is the time that has really passed. */
  const fill = () => {
    const bar = side.querySelector('[data-fill]');
    const left = bar && new Date(mine().dueAt) - Date.now();
    if (!bar || left <= 0) return;
    const from = Math.max(0, 1 - left / WAIT_MS);
    if (calm()) { bar.style.transform = `scaleX(${from})`; return; }
    bar.animate([{ transform: `scaleX(${from})` }, { transform: 'scaleX(1)' }], { duration: left, fill: 'backwards' });
  };

  const panel = (payment) => {
    const isMine = payment.id === mine()?.id;
    return html`${closeButton}${details(payment, isMine && payment.quick && '20 seconds after you approve')}
      ${isMine ? steps(payment, trying) : example(payment)}
      <p class="problem" id="panel-problem" role="alert"></p>
      ${isMine && FINAL.includes(payment.status) && html`<p class="demo-next">${available && html`<button type="button" class="text-button" data-action="new" data-key="another">Write another</button>`}
        <a href="/calendar" data-key="own">Use my own calendar</a></p>`}`;
  };

  const guide = () => {
    const payment = mine();
    const state = { payment, isWriting, isOpen: Boolean(payment) && openId === payment.id, canTry: payment?.status === 'approved' && new Date(payment.dueAt) - Date.now() > TRY_MS };
    if (available || payment) drawGuide(root, state);
  };

  const draw = () => {
    const open = data.payments.find((p) => p.id === openId);
    paint(root.querySelector('.side-money'), wallet(data, asset));
    paint(root.querySelector('.small'), smallMonth({ date: small, shown: isWeek ? range : { from: 0, to: 0 }, path }));
    paint(grid, isWeek
      ? calendar({ start: range.from, payments: data.payments, day, selectedId: open?.id, landedId })
      : html`${month({ date: asked, payments: data.payments, selectedId: open?.id, path, canAdd: false, firstId: mine()?.id })}${agenda({ date: asked, payments: data.payments, selectedId: open?.id })}`);
    workspace.classList.toggle('workspace-open', Boolean(open || isWriting));
    side.hidden = !open && !isWriting;
    if (paint(side, isWriting ? form(asset, later) : open ? panel(open) : '')) fill();
    guide();
  };

  let scrolledTo = 0;
  /** Opens a payment, the form for a new one, or nothing. */
  const show = ({ id = null, writing = false }) => {
    const key = opener()?.dataset.key;
    if ((id || writing) && !openId && !isWriting) scrolledTo = window.scrollY;
    openId = id;
    isWriting = writing;
    paint(side, '');
    draw();
    if (!id && !writing) {
      if (onPhone()) window.scrollTo(0, scrolledTo);
      if (key) byKey(key)?.focus({ preventScroll: true });
      return;
    }
    placePanel();
    const first = side.querySelector(writing ? '#name' : '#panel-title');
    first.focus({ preventScroll: true });
    if (writing) first.setSelectionRange(first.value.length, first.value.length); // it's filled in, so go on from its end
    if (onPhone()) window.scrollTo(0, 0);
    else side.scrollIntoView({ block: 'nearest' });
  };

  /** The money has arrived: the block jumps, and squares fly out of it. */
  const land = () => {
    const block = blockOf(mine().id);
    if (calm() || !block) return;
    const paid = block.getBoundingClientRect();
    const from = workspace.getBoundingClientRect();
    block.animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], spring(300, 14));
    scatter(root.querySelector('.bits'), { x: paid.left - from.left + paid.width / 2, y: paid.top - from.top + paid.height / 2 });
  };

  /** Takes in what the server says about the visitor's own payment. */
  const update = (next) => {
    if (signal.aborted) return;
    const moved = next.status !== mine().status;
    data.payment = next;
    data.payments = data.payments.map((p) => (p.id === next.id ? next : p));
    if (moved) {
      landedId = next.status === 'paid' ? next.id : null;
      announce(`${statusWord[next.status]}: ${next.name}, ${next.amount} ${next.asset}`);
    }
    draw();
    if (moved && openId === next.id) placePanel(true);
    if (moved && next.status === 'paid') land();
  };

  const showProblem = (error) => {
    const place = side.querySelector('#panel-problem');
    if (place) place.textContent = error ? problemText(error) : '';
  };

  const ask = async (kind) => {
    const { id } = mine();
    trying = kind;
    showProblem(null);
    draw();
    let problem = null;
    let answer = null;
    try {
      answer = await (kind === 'cancel' ? api.cancelDemo(id) : api.tryDemo(id, kind));
    } catch (error) {
      problem = error;
    }
    if (signal.aborted) return;
    trying = null;
    // The answer to an early try can come after the payment moved on, so only its proof is taken.
    if (answer && kind === 'cancel') update(answer);
    else if (answer) {
      update({ ...mine(), tries: answer.tries });
      announce('Refused. No money moved.');
    } else draw();
    placePanel(true);
    if (problem) showProblem(problem);
  };

  draw();
  onActions(root, signal, {
    open: ({ dataset }) => show({ id: dataset.id }),
    close: () => show({}),
    new: () => show({ writing: true }),
    'close-guide': () => {
      closeGuide();
      guide();
      placePanel();
      (side.hidden ? byKey('new') : side.querySelector('#panel-title'))?.focus({ preventScroll: true });
    },
    small: ({ dataset }) => { small = addMonths(small, Number(dataset.by)); draw(); },
    day: ({ dataset }) => { day = dataset.day; draw(); },
    early: () => ask('early'),
    twice: () => ask('again'),
    cancel: () => ask('cancel'),
    approve: async (button) => {
      busy = true;
      showProblem(null);
      try {
        const next = await whileBusy(button, 'Approving…', () => api.approveDemo(mine().id));
        update(next);
        if (!signal.aborted) side.querySelector('#panel-title')?.focus({ preventScroll: true });
      } catch (error) {
        showProblem(error);
      } finally {
        busy = false;
      }
    },
  });

  const read = (element) => Object.fromEntries([...new FormData(element)].map(([key, value]) => [key, value.trim()]));
  root.addEventListener('input', ({ target }) => {
    if (target.form) paint(target.form.querySelector('.written'), whenPaid(read(target.form)));
    if (target.name === 'pay') placePanel(true);
    if (target.form?.querySelector('[aria-invalid="true"]')) showProblems(target.form, problemsOf(read(target.form)));
  }, { signal });
  root.addEventListener('submit', async (event) => {
    event.preventDefault();
    const element = event.target;
    const button = element.querySelector('.button');
    if (button.getAttribute('aria-disabled') === 'true') return;
    showProblem(null);
    if (!showProblems(element, problemsOf(read(element)))) {
      placePanel(true);
      return element.querySelector('[aria-invalid="true"]').focus();
    }
    try {
      const { name, amount, note, ...typed } = read(element);
      const dueAt = pickedTime(typed)?.toISOString();
      const made = await whileBusy(button, 'Adding…', () => api.startDemo({ name, amount, note, dueAt }));
      if (!signal.aborted) navigate(`/demo/${made.id}${isWeek ? '?view=week' : ''}`);
    } catch (error) {
      if (FIELD_OF[error.code]) showProblems(element, { [FIELD_OF[error.code]]: problemText(error) });
      else showProblem(error);
      placePanel(true);
    }
  }, { signal });

  root.addEventListener('keydown', ({ key }) => { if (key === 'Escape' && (openId || isWriting) && !busy) show({}); }, { signal });
  grid.addEventListener('click', ({ target }) => { if (!busy && !target.closest('button, a') && (openId || isWriting)) show({}); }, { signal });
  window.addEventListener('resize', () => placePanel(), { signal });

  // Someone new gets the form at once, beside the full calendar. A phone has room for one of them, so there the calendar comes first.
  if (data.payments.some((p) => p.id === params.id)) show({ id: params.id });
  else if (!params.id && !query.has('date') && !query.has('view') && available && !onPhone()) show({ writing: true });

  let checks = 0;
  repeat(1500, signal, async () => {
    if (busy) return;
    checks += 1;
    try {
      // One that is due much later is only looked at with the rest of the calendar.
      if (mine() && !FINAL.includes(mine().status) && new Date(mine().dueAt) - Date.now() < 3 * WAIT_MS) {
        const next = await api.getDemo(mine().id);
        if (!busy) update({ ...next, tries: { ...next.tries, early: next.tries.early ?? mine().tries.early } });
      } else if (checks % 8 === 0) {
        const next = await api.getDemoCalendar(range.from, range.to, params.id);
        if (signal.aborted || busy) return;
        data = trying ? data : next;
        draw();
      }
    } catch {
      // A missed check is harmless. The next one runs in a moment.
    }
  });
}
