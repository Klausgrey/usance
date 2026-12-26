import { api, isSample } from '../api/index.js';
import { problemText } from '../lib/copy.js';
import { hourLabel } from '../lib/dates.js';
import { onActions, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { cross, go, tick } from './icons.js';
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

const proof = {
  paid: 'bba4f9a479226691fcd38c9319e1d74fec7b08bbe4e088c16050599cc8d64d8e',
  early: '66ccdc9e2c1d63736d25d4482803c85648aeafccb9129d390654e7cdd9a2c4b9',
  again: '0f82819989fb8acd966659613010a2cf6fdfc45c120500b72f3813d104dca52d',
};
const proofLink = (hash, label) => html`<a href="${explorerUrl(hash)}" target="_blank" rel="noopener">${label}<span class="sr-only"> (opens in a new tab)</span></a>`;

const page = html`
  <div class="land">
    <section class="hero">
      <h1><span>Write it in your calendar.</span> <span>It gets paid.</span></h1>
      <div class="hero-start">
        <p class="hero-lead"><span>Add “Pay Bola 20 USDC” to Friday at 2pm.</span> <span>Approve it once, and the money goes out around 2pm.</span></p>
        <div class="hero-actions">
          <button type="button" class="button button-go" data-action="demo"><span data-label>Try it with test money</span>${go}</button>
          <a class="land-own button button-plain" href="/setup">Use my own calendar</a>
        </div>
        <p class="quiet" id="demo-note"></p>
        <p class="problem" id="demo-problem" role="alert"></p>
      </div>
    </section>
    ${stage}

    <section class="land-line">
      <h2>One payment, from Thursday to Friday</h2>
      <p>You write it on Thursday and approve it once with your own Stellar wallet. Usance never holds your key. Close the page after that, or cancel with the same wallet any time before Friday at 2pm. Then Bola gets 20 USDC, and you get a link anyone can check.</p>
    </section>

    <section class="land-allow">
      <div>
        <h2>Your approval covers this payment only</h2>
        <p class="land-terms">Pay <b>Bola</b> <b>20 USDC</b> on <b>Friday between 2:00 and 4:00&nbsp;pm</b>, <b>once</b>.</p>
        <p>The contract on Stellar checks every part of that. A different person or a different amount is refused, because you never approved it.</p>
      </div>
      <div class="land-tries">
        <table>
          <caption class="sr-only">What happens to four attempts to send this payment</caption>
          <tbody>
            <tr><th scope="row">1:30 pm</th><td>${cross}Too early, refused</td><td>${proofLink(proof.early, 'See the early attempt')}</td></tr>
            <tr class="try-paid"><th scope="row">2:00 pm</th><td>${tick}Bola gets 20 USDC</td><td>${proofLink(proof.paid, 'See the payment')}</td></tr>
            <tr><th scope="row">3:00 pm</th><td>${cross}A second time, refused</td><td>${proofLink(proof.again, 'See the second attempt')}</td></tr>
            <tr><th scope="row">4:30 pm</th><td>${cross}Too late, refused</td><td></td></tr>
          </tbody>
        </table>
        <p class="quiet">The links open real attempts on Stellar’s test network. We made them with 0.10 USDC, at other times of day.</p>
      </div>
    </section>

    <section class="land-who">
      <h2>For people who pay others in USDC on agreed dates</h2>
      <div>
        <p>A client paying a freelancer, say, or a lead paying a small team. The person you pay doesn’t need Usance. They only need a Stellar wallet that can hold USDC.</p>
        <a class="land-first button" href="/setup">Use my own calendar</a>
      </div>
    </section>
  </div>`;

/** The words and links that depend on the server. Changed in place, so nothing on the page starts over. */
function fill(root, { config, me }) {
  const { available, reason, asset } = config?.demo ?? { available: true };
  const working = isSample
    ? 'Shows the steps with sample data for now. Nothing is sent.'
    : `Sends 0.10 ${asset ? `test ${asset}` : 'in test money'} on Stellar’s test network. No login and no wallet needed.`;
  root.querySelector('#demo-note').textContent = available ? working : problemText(reason);

  const button = root.querySelector('[data-action="demo"]');
  if (!button.dataset.busy) {
    if (available) button.removeAttribute('aria-disabled');
    else button.setAttribute('aria-disabled', 'true');
    if (available) button.removeAttribute('aria-describedby');
    else button.setAttribute('aria-describedby', 'demo-note');
  }
  for (const link of root.querySelectorAll('.land-own, .land-first')) link.setAttribute('href', me ? '/calendar' : '/setup');
  for (const link of root.querySelectorAll('.land-own, .land-first')) link.textContent = me ? 'Go to your week' : 'Use my own calendar';
}

let latest;

export function landing(root, context) {
  const { signal, navigate } = context;
  latest = context;
  // Until the server has answered, assume the demo is open. Starting it checks again.
  paint(root, page);
  fill(root, context);
  const replay = playStage(root.querySelector('.stage'), signal, context.config ? 0 : 1500);

  onActions(root, signal, {
    replay,
    demo: async (button) => {
      const problem = root.querySelector('#demo-problem');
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
