import '../styles/demo.css';
import { api, isSample } from '../api/index.js';
import { problemText, reasonText, statusWord } from '../lib/copy.js';
import { MINUTE, dateKey, startOfWeek, time, weekTitle } from '../lib/dates.js';
import { announce, onActions, repeat, whileBusy } from '../lib/dom.js';
import { calm, scatter, spring } from '../lib/motion.js';
import { html, paint } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { showAmount } from '../lib/money.js';
import { calendar, rangeAround } from './calendar.js';
import { tick } from './icons.js';
import { goesOut, panel } from './panel.js';

const FINAL = ['paid', 'not_paid', 'missed', 'cancelled'];
const FAILED = ['not_paid', 'missed', 'cancelled'];
const WAIT = 2 * MINUTE; // the server makes every sample payment due two minutes after it is written

/** A real testnet payment that was sent before its time, and refused by the contract. */
const REFUSED = explorerUrl('66ccdc9e2c1d63736d25d4482803c85648aeafccb9129d390654e7cdd9a2c4b9');

const money = (p) => `${showAmount(p.amount)} ${p.asset}`;
const isLate = (p) => new Date(p.dueAt) <= Date.now();

/** Where the payment is: 0 approve, 1 wait, 2 the end. */
function position({ status }) {
  if (status === 'planned') return 0;
  return FINAL.includes(status) ? 2 : 1;
}

/** The moment happening now, in large type, and a line about it. */
function now(payment) {
  switch (payment.status) {
    case 'planned':
      return ['Press Approve', isLate(payment)
        ? 'Its time has come, so it goes out as soon as you approve.'
        : `Check the name, the address and the amount first. It’s due at ${time(payment.dueAt)}.`];
    case 'approved':
      return [html`<span data-countdown="${payment.dueAt}">${goesOut(payment.dueAt)}</span>`,
        `Its time is ${time(payment.dueAt)}. You can leave this page and come back.`];
    case 'sending':
      return payment.unsure
        ? ['Checking', 'We’re finding out whether it went through.']
        : ['Sending', 'It’s on its way. This takes a few seconds.'];
    case 'paid': {
      const seconds = Math.round((new Date(payment.paidAt) - new Date(payment.dueAt)) / 1000);
      const after = seconds > 0 && seconds < 60 ? ` That was ${seconds} ${seconds === 1 ? 'second' : 'seconds'} after its time.` : '';
      return [`Paid at ${time(payment.paidAt)}`, `${payment.name} received ${money(payment)}.${after}`];
    }
    default:
      // The label above already says "Not paid" or "Missed", so the sentence doesn't start with it again.
      return ['It didn’t go out', payment.status === 'cancelled' ? 'No money left the account.' : reasonText(payment.reason).replace(/^(Not paid|Missed)\. /, '')];
  }
}

/** Approve, wait, paid: one line of time. Its colours are the colours of the block. */
function moments(payment, justPaid) {
  const at = position(payment);
  const failed = FAILED.includes(payment.status);
  const [title, text] = now(payment);
  const labels = ['Approve', 'Wait', failed ? statusWord[payment.status] : 'Paid'];
  return html`<ol class="moments" data-at="${at}">${labels.map((label, i) => {
    const isPast = i < at && !(payment.status === 'missed');
    const colour = i > at ? 'ahead' : [at === 0 ? 'planned' : 'approved', 'approved', failed ? 'failed' : 'paid'][i];
    const bar = i < at && !isPast ? 'ahead' : colour;
    return html`<li ${i === at && html`aria-current="step"`}>
      <div class="moment-bar"><i class="bar-${bar}${i === 2 && justPaid && ' bar-landed'}" ${i === 1 && payment.status === 'approved' && html`data-fill`}></i></div>
      <p class="moment-label">${isPast && html`${tick}<span class="sr-only">Done:</span>`} ${label}</p>
      ${i === at && html`<div class="moment-now"><p class="moment-title">${title}</p><p>${text}</p></div>`}</li>`;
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
      <p><a class="button button-plain" href="/setup" data-key="to-setup">Go to setup</a></p></section>${whyWait}`;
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
    <div class="moments-slot"></div>
    <div class="window">
      <div class="toolbar"><p class="toolbar-title">${weekTitle(startOfWeek(payment.dueAt))}</p></div>
      <div class="workspace workspace-demo"><div class="workspace-week"></div><aside class="panel" aria-labelledby="panel-title"></aside><div class="bits" aria-hidden="true"></div></div>
    </div>
    <div class="behind"></div></div>`);
  const line = root.querySelector('.moments-slot');
  const week = root.querySelector('.workspace-week');
  const side = root.querySelector('.panel');

  /** The wait fills with blue at the speed of the clock. It is the time that has really passed. */
  const fill = () => {
    const bar = line.querySelector('[data-fill]');
    const left = new Date(payment.dueAt) - Date.now();
    if (!bar || left <= 0 || calm()) return;
    const from = Math.max(0, 1 - left / WAIT);
    bar.animate([{ transform: `scaleX(${from})` }, { transform: 'scaleX(1)' }], { duration: left, fill: 'backwards' });
  };

  const draw = ({ moved = false } = {}) => {
    if (paint(line, moments(payment, Boolean(landedId)))) {
      fill();
      if (moved && !calm()) {
        line.querySelector('.moment-now').animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      }
    }
    paint(week, calendar({
      start: startOfWeek(payment.dueAt), payments: [payment], day: dateKey(payment.dueAt),
      selectedId: payment.id, landedId, range: rangeAround(payment.dueAt),
    }));
    paint(side, html`${panel(payment, { isDemo: true, isSample })}
      ${payment.asset === 'XLM' && html`<p class="quiet">This is a local run, so it pays in test XLM instead of USDC.</p>`}
      ${FINAL.includes(payment.status) && html`<p><button type="button" class="button button-plain" data-action="again" data-key="again">Try another payment</button></p>`}`);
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
