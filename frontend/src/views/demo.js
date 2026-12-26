import '../styles/demo.css';
import { api, isSample } from '../api/index.js';
import { CHECKING, problemText, reasonText, statusWord } from '../lib/copy.js';
import { MINUTE, dateKey, startOfWeek, time } from '../lib/dates.js';
import { announce, onActions, repeat, whileBusy } from '../lib/dom.js';
import { calm, scatter, spring } from '../lib/motion.js';
import { html, paint } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { calendar, rangeAround } from './calendar.js';
import { cross, tick } from './icons.js';
import { details, goesOut, money, promise, proof } from './panel.js';

const FINAL = ['paid', 'not_paid', 'missed', 'cancelled'];
const FAILED = ['not_paid', 'missed', 'cancelled'];
const WAIT = 2 * MINUTE; // the server makes every sample payment due two minutes after it is written

/** A real testnet payment that was sent before its time, and refused by the contract. */
const REFUSED = explorerUrl('66ccdc9e2c1d63736d25d4482803c85648aeafccb9129d390654e7cdd9a2c4b9');

const isLate = (p) => new Date(p.dueAt) <= Date.now();

/** Where the payment is: 0 approve, 1 wait, 2 the end. */
function position({ status }) {
  if (status === 'planned') return 0;
  return FINAL.includes(status) ? 2 : 1;
}

/** What is happening at the current step, with the one thing to press if there is one. */
function now(payment) {
  switch (payment.status) {
    case 'planned':
      return html`<p>${promise(payment)}${isLate(payment) && ' Its time has come, so it goes out as soon as you approve.'}</p>
        <p><button type="button" class="button" data-action="approve" data-key="approve">Approve ${money(payment)}</button></p>`;
    case 'approved':
      return html`<p class="countdown"><span data-countdown="${payment.dueAt}">${goesOut(payment.dueAt)}</span></p>
        <div class="wait"><i data-fill></i></div>
        <p>There’s nothing more to do. You can leave this page and come back.</p>`;
    case 'sending':
      return html`<p>${payment.unsure ? CHECKING : 'It’s on its way. This takes a few seconds.'}</p>`;
    case 'paid': {
      const seconds = Math.round((new Date(payment.paidAt) - new Date(payment.dueAt)) / 1000);
      const after = seconds > 0 && seconds < 60 ? ` That was ${seconds} ${seconds === 1 ? 'second' : 'seconds'} after its time.` : '';
      return html`<p>${payment.name} received ${money(payment)} at ${time(payment.paidAt)}.${after}</p>${proof(payment, isSample)}`;
    }
    default:
      return html`<p>${payment.status === 'cancelled' ? 'No money left the account.' : reasonText(payment.reason).replace(/^(Not paid|Missed)\. /, '')}</p>`;
  }
}

/** Approve, wait, paid, one under the other. The step you are on says what to do. */
function steps(payment) {
  const at = position(payment);
  const failed = FAILED.includes(payment.status);
  const labels = ['Approve it', `Wait for ${time(payment.dueAt)}`, failed ? statusWord[payment.status] : 'Paid'];
  return html`<ol class="track">${labels.map((label, i) => {
    const isDone = (i < at && payment.status !== 'missed') || (i === 2 && at === 2 && !failed);
    const icon = isDone ? html`${tick}<span class="sr-only">Done:</span>` : failed && i === 2 && cross;
    return html`<li class="${isDone && 'track-done'}${failed && i === 2 && ' track-failed'}" ${i === at && html`aria-current="step"`}>
      <span class="track-mark">${icon}</span><h3>${label}</h3>${i === at && html`<div class="track-now">${now(payment)}</div>`}</li>`;
  })}</ol>`;
}

const row = (title, text) => html`<div><dt>${title}</dt><dd>${text}</dd></div>`;

/** What is really going on behind the wait, in the tense that fits. */
function behind(payment) {
  const window = `between ${time(payment.dueAt)} and ${time(payment.expiresAt)}`;
  const whyWait = html`<section><h2>Why there is no “pay now” button</h2>
    <p>The time is part of what you approve. Until then the contract on Stellar refuses to pay, even when our server asks.</p>
    <p>We tried one early to test it. <a href="${REFUSED}" target="_blank" rel="noopener" data-key="refused">See the refused payment on Stellar Expert</a>. It opens in a new tab.</p></section>`;
  if (payment.status === 'paid') return html`<section><h2>Now with your own calendar</h2>
      <p>Connect Google and a Stellar wallet, save the people you pay, and write the next one yourself. It’s still test money.</p>
      <p><a class="button button-plain" href="/calendar" data-key="to-calendar">Use my own calendar</a></p></section>${whyWait}`;
  if (FINAL.includes(payment.status)) return whyWait;
  return html`<section><h2>${payment.status === 'planned' ? 'What approving does' : 'While you wait'}</h2>
    <dl>
      ${row('The money', 'It stays in the wallet until the payment goes out. Approving doesn’t move it.')}
      ${row('The contract', `It keeps the approval on Stellar: ${money(payment)}, to ${payment.name}’s address, once, ${window}.`)}
      ${row('Our server', 'It asks the contract to pay when the time comes. It can’t change the amount or the address.')}
    </dl></section>${whyWait}`;
}

/** The judge demo: one sample payment, from calendar event to paid, with our own test wallet. */
export async function demo(root, { params, signal, navigate }) {
  let payment = await api.getDemo(params.id);
  if (signal.aborted) return;
  let landedId = null;

  paint(root, html`<div class="page-demo">
    <div class="page-top"><h1>Test payment</h1>
      <p>This sample uses our test wallet and a sample calendar event. With your own wallet, we never see your key.</p>
    </div>
    <div class="workspace workspace-demo"><section class="panel" aria-labelledby="panel-title"></section>
      <div class="window workspace-week"></div><div class="bits" aria-hidden="true"></div></div>
    <div class="behind"></div></div>`);
  const week = root.querySelector('.workspace-week');
  const side = root.querySelector('.panel');

  /** The wait fills with blue at the speed of the clock. It is the time that has really passed. */
  const fill = () => {
    const bar = side.querySelector('[data-fill]');
    const left = new Date(payment.dueAt) - Date.now();
    if (!bar || left <= 0) return;
    const from = Math.max(0, 1 - left / WAIT);
    if (calm()) { bar.style.transform = `scaleX(${from})`; return; }
    bar.animate([{ transform: `scaleX(${from})` }, { transform: 'scaleX(1)' }], { duration: left, fill: 'backwards' });
  };

  const draw = ({ moved = false } = {}) => {
    paint(week, calendar({
      start: startOfWeek(payment.dueAt), payments: [payment], day: dateKey(payment.dueAt),
      landedId, range: rangeAround(payment.dueAt),
    }));
    const isNew = paint(side, html`${details(payment)}${steps(payment)}
      <p class="problem" id="panel-problem" role="alert"></p>
      ${payment.asset === 'XLM' && html`<p class="quiet">This is a local run, so it pays in test XLM instead of USDC.</p>`}
      ${FINAL.includes(payment.status) && html`<p><button type="button" class="button button-plain" data-action="again" data-key="again">Try another payment</button></p>`}`);
    if (isNew) fill();
    if (isNew && moved && !calm()) {
      side.querySelector('.track-now').animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
    paint(root.querySelector('.behind'), behind(payment));
  };

  /** The money has arrived: the block jumps, and squares fly out of it. */
  const land = () => {
    const space = root.querySelector('.workspace-demo');
    const paid = week.querySelector('.block').getBoundingClientRect();
    const from = space.getBoundingClientRect();
    week.querySelector('.block').animate([{ transform: 'scale(1.08)' }, { transform: 'none' }], spring(300, 14));
    scatter(space.querySelector('.bits'), { x: paid.left - from.left + paid.width / 2, y: paid.top - from.top + 20 });
  };

  const update = (next) => {
    if (signal.aborted) return;
    const moved = next.status !== payment.status;
    if (moved) {
      landedId = next.status === 'paid' ? next.id : null;
      announce(`${statusWord[next.status]}: ${next.name}, ${next.amount} ${next.asset}`);
    }
    payment = next;
    draw({ moved });
    if (moved && next.status === 'paid' && !calm()) land();
  };

  const showProblem = (error) => { root.querySelector('#panel-problem').textContent = error ? problemText(error) : ''; };
  draw();

  let busy = false;
  onActions(root, signal, {
    open: () => root.querySelector('#panel-title').focus(),
    approve: async (button) => {
      busy = true;
      showProblem(null);
      try {
        const next = await whileBusy(button, 'Approving…', () => api.approveDemo(payment.id));
        update(next);
        if (!signal.aborted) root.querySelector('#panel-title').focus();
      } catch (error) {
        showProblem(error);
      } finally {
        busy = false;
      }
    },
    again: async (button) => {
      showProblem(null);
      try {
        const next = await whileBusy(button, 'Writing the event…', () => api.startDemo());
        if (!signal.aborted) navigate(`/demo/${next.id}`);
      } catch (error) {
        showProblem(error);
      }
    },
  });

  repeat(3000, signal, async () => {
    if (busy || (FINAL.includes(payment.status) && (payment.hash || isSample))) return;
    try {
      const next = await api.getDemo(payment.id);
      if (!busy) update(next);
    } catch {
      // A missed check is harmless. The next one runs in three seconds.
    }
  });
}
