import { api, isSample } from '../api/index.js';
import { problemText } from '../lib/copy.js';
import { hourLabel } from '../lib/dates.js';
import { onActions, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { go, tick } from './icons.js';
import { more, playPictures } from './landing-more.js';
import { playStage } from './landing-motion.js';

const DAYS = [['Mon', 21], ['Tue', 22], ['Wed', 23], ['Thu', 24], ['Fri', 25]];
const HOURS = [13, 14, 15, 16, 17];

// The other payments in the example week. Bola's is written by the animation.
const OTHERS = [
  { day: 1, hour: 14, who: 'Ada', amount: 45, state: 'paid' },
  { day: 2, hour: 13, long: 2, who: 'Musa', amount: 25, state: 'paid' },
  { day: 3, hour: 14, long: 2, who: 'Tunde', amount: 120, state: 'failed' },
  { day: 4, hour: 13, who: 'Ngozi', amount: 80, state: 'paid' },
  { day: 4, hour: 15, long: 2, who: 'Zainab', amount: 60, state: 'approved' },
];
const WORDS = { paid: 'Paid', failed: 'Not paid, low balance', approved: 'Approved' };

const other = ({ day, hour, long = 1, who, amount, state }) => html`
  <div class="pay stage-other look-${state}" style="--day:${day};--row:${hour - HOURS[0] + 1};--long:${long}" data-day="${day}">
    <strong>Pay ${who} ${amount} USDC</strong><span>${hourLabel(hour)}</span>${long > 1 && html`<span class="pay-state">${WORDS[state]}</span>`}</div>`;

const digits = html`<span class="reel"><span>${[...'0123456789'].map((d) => html`<i>${d}</i>`)}</span></span>`;

const stage = html`
  <div class="stage" data-step="paid">
    <div class="stage-wash stage-wash-approved"></div><div class="stage-wash stage-wash-paid"></div>
    <div class="stage-top">
      <p class="line line-write" aria-hidden="true"><span class="line-words"><span data-word="title">Pay Bola 20 USDC</span> <span data-word="time">Friday at 2pm</span></span><i class="caret"></i></p>
      <p class="line line-wait" aria-hidden="true">Friday at 2pm, needs your OK</p>
      <p class="line line-ok" aria-hidden="true">Approved, waiting for 2pm</p>
      <p class="line line-paid" aria-hidden="true">${tick}<span>Bola has</span> <span class="reels">${digits}${digits}</span> <span>USDC</span></p>
    </div>
    <div class="sheet">
      <div class="sheet-days" aria-hidden="true"><span></span>${DAYS.map(([day, date], i) => html`<span data-day="${i + 1}">${day} <b>${date}</b></span>`)}</div>
      <div class="sheet-body">
        ${HOURS.map((hour, i) => html`<span class="sheet-hour" style="--row:${i + 1}" aria-hidden="true">${hourLabel(hour)}</span>`)}
        <div class="sheet-others" aria-hidden="true">${OTHERS.map(other)}</div>
        <span class="slot" style="--day:5;--row:2;--long:2" aria-hidden="true"></span>
        <div class="pay bola" style="--day:5;--row:2;--long:2">
          <span class="coat coat-approved" aria-hidden="true"></span><span class="coat coat-paid" aria-hidden="true"></span>
          <strong data-land="title">Pay Bola 20 USDC</strong><span data-land="time">2 pm</span>
          <span class="bola-state" aria-hidden="true"><span data-for="approved">${tick}Approved</span><span data-for="paid">${tick}Paid at 2:00 pm</span></span>
          <button type="button" class="hold" data-key="hold" hidden><span>Approve</span><span class="hold-fill" aria-hidden="true">Approve</span></button>
        </div>
        <span class="stage-now" aria-hidden="true"></span>
      </div>
    </div>
    <div class="bits" aria-hidden="true"></div>
  </div>
  <p class="stage-note quiet">An example week with made-up people. Nothing is sent. <button type="button" class="text-button" data-action="replay" data-key="replay">Play it again</button></p>`;

const page = html`
  <div class="land">
    <section class="hero">
      <h1><span>Write it in your calendar.</span> <span>It gets paid.</span></h1>
      <div class="hero-start">
        <p class="hero-lead"><span>Add “Pay Bola 20 USDC” to Friday at 2pm.</span> <span>Approve it once, and the money goes out around 2pm.</span></p>
        <div class="hero-actions">
          <button type="button" class="button button-go" data-action="demo"><span data-label>Try it with test money</span>${go}</button>
          <a class="land-own button button-plain" href="/calendar">Use my own calendar</a>
        </div>
        <p class="quiet" id="demo-note"></p>
        <p class="problem" role="alert"></p>
      </div>
    </section>
    ${stage}

    ${more}
  </div>`;

/** The words and links that depend on the server. Changed in place, so nothing on the page starts over. */
function fill(root, { config, me }) {
  const { available, reason, asset } = config?.demo ?? { available: true };
  const working = isSample
    ? 'Shows the steps with sample data for now. Nothing is sent.'
    : `Sends 0.10 ${asset ? `test ${asset}` : 'in test money'} on Stellar’s test network. No login and no wallet needed.`;
  root.querySelector('#demo-note').textContent = available ? working : problemText(reason);

  for (const button of root.querySelectorAll('[data-action="demo"]')) {
    if (button.dataset.busy) continue;
    if (available) button.removeAttribute('aria-disabled');
    else button.setAttribute('aria-disabled', 'true');
    if (available) button.removeAttribute('aria-describedby');
    else button.setAttribute('aria-describedby', 'demo-note');
  }
  for (const link of root.querySelectorAll('.land-own')) link.textContent = me ? 'Go to your calendar' : 'Use my own calendar';
}

let latest;

export function landing(root, context) {
  const { signal, navigate } = context;
  latest = context;
  // Until the server has answered, assume the demo is open. Starting it checks again.
  paint(root, page);
  fill(root, context);
  const replay = playStage(root.querySelector('.stage'), signal, context.config ? 0 : 1500);

  playPictures(root, signal);

  onActions(root, signal, {
    replay,
    demo: async (button) => {
      const problem = button.closest('section').querySelector('.problem');
      problem.textContent = '';
      button.dataset.busy = 'true';
      try {
        const demo = await whileBusy(button, 'Writing the event…', () => api.startDemo());
        // The page may have been called again since the press, so ask the page itself if it's still here.
        if (button.isConnected) navigate(`/demo/${demo.id}`);
      } catch (error) {
        problem.textContent = problemText(error);
      } finally {
        delete button.dataset.busy;
        if (button.isConnected) fill(root, latest);
      }
    },
  });
}
