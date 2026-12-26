import { api, isSample } from '../api/index.js';
import { problemText } from '../lib/copy.js';
import { hourLabel } from '../lib/dates.js';
import { onActions, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { stamp, tick } from './icons.js';
import { arrive, playStory } from './landing-motion.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];
const WORDS = { paid: 'Paid', failed: 'Not paid, low balance', approved: 'Approved', planned: 'Needs your OK' };

// The example week, seen on Thursday evening. `from` is where the block flies in from: x, y, turn.
const WEEK = [
  { day: 5, hour: 14, long: 2, who: 'Bola', amount: 20, state: 'planned', from: [260, -190, 14] },
  { day: 5, hour: 11, who: 'Ada', amount: 30, state: 'approved', from: [60, -260, -12] },
  { day: 6, hour: 12, long: 2, who: 'Zainab', amount: 60, state: 'approved', from: [340, 40, 10] },
  { day: 4, hour: 14, who: 'Chidi', amount: 15, state: 'paid', from: [80, 280, -9] },
  { day: 7, hour: 10, who: 'Musa', amount: 35, state: 'planned', from: [220, -160, -16] },
  { day: 6, hour: 16, who: 'Kemi', amount: 12, state: 'planned', from: [180, 240, 12] },
  { day: 7, hour: 15, long: 2, who: 'Ada', amount: 45, state: 'approved', from: [300, 120, 8] },
  { day: 3, hour: 16, long: 2, who: 'Tunde', amount: 120, state: 'failed', from: [-60, 260, 11] },
  { day: 4, hour: 11, long: 2, who: 'Ngozi', amount: 80, state: 'paid', from: [90, -300, -8] },
  { day: 1, hour: 16, who: 'Ada', amount: 45, state: 'paid', from: [-260, 120, -14] },
  { day: 2, hour: 17, who: 'Musa', amount: 25, state: 'paid', from: [-160, 220, 9] },
];

const weekBlock = ({ day, hour, long = 1, who, amount, state, from: [x, y, turn] }, i) => html`
  <div class="land-event land-${state} land-day-${day}" style="--day:${day};--row:${hour - 7};--long:${long};--i:${i};--x:${x}px;--y:${y}px;--turn:${turn}deg">
    <p><strong>${who} ${amount} USDC</strong> <span>${hourLabel(hour)}</span> <span class="land-event-state">${(state === 'paid' || state === 'approved') && tick}${WORDS[state]}</span></p>
  </div>`;

const typed = [...'Pay Bola 20 USDC'].map((letter, i) => (letter === ' ' ? ' ' : html`<span class="land-letter" style="--i:${i}">${letter}</span>`));

/** One coat of the big block. All three hold the same words in the same place, so colour can sweep over them. */
const coat = (state, status, next, mark) => html`
  <span class="land-coat land-coat-${state} land-${state}" aria-hidden="true">
    <span class="land-coat-time">Friday, 2:00 pm</span>
    <span class="land-coat-title">${typed}</span>
    <span class="land-coat-status">${status}</span>
    <span class="land-coat-next">${next}</span>
    ${mark}
  </span>`;

const proof = {
  paid: 'bba4f9a479226691fcd38c9319e1d74fec7b08bbe4e088c16050599cc8d64d8e',
  early: '66ccdc9e2c1d63736d25d4482803c85648aeafccb9129d390654e7cdd9a2c4b9',
  again: '0f82819989fb8acd966659613010a2cf6fdfc45c120500b72f3813d104dca52d',
};
const proofLink = (hash, label) => html`<a href="${explorerUrl(hash)}" target="_blank" rel="noopener">${label}<span class="sr-only"> (opens in a new tab)</span></a>`;

const page = html`
  <div class="land">
    <section class="land-week">
      ${HOURS.map((hour) => html`<span class="land-hour" style="--row:${hour - 7}" aria-hidden="true">${hourLabel(hour)}</span>`)}
      ${DAYS.map((day, i) => html`<span class="land-dayline land-day-${i + 1}" style="--day:${i + 1}" aria-hidden="true">${day}</span>`)}
      <h1 class="land-headline"><span>Write it in your calendar.</span> <span>It gets paid.</span></h1>
      <div class="land-start">
        <p class="land-lead">Add “Pay Bola 20 USDC” to Friday at 2pm. Approve it once, and the money goes out around 2pm.</p>
        <div class="land-actions">
          <button type="button" class="button" data-action="demo">Try it with test money</button>
          <a class="land-own" href="/setup">Use my own calendar</a>
        </div>
        <p class="quiet" id="demo-note"></p>
        <p class="problem" id="demo-problem" role="alert"></p>
      </div>
      <div class="land-events" aria-hidden="true">${WEEK.map(weekBlock)}</div>
    </section>
    <p class="land-caption quiet">This week is an example. The people and amounts are made up.</p>

    <section class="land-story" data-state="planned">
      <div class="land-story-words">
        <h2>Follow Bola’s payment</h2>
        <p>Press the block to move it along. It’s an example, so nothing is sent.</p>
        <div class="land-says">
          <p data-for="planned"><strong>Written.</strong> The event title says who and how much. The event time says when.</p>
          <p data-for="approved"><strong>Approved.</strong> You sign once with your own wallet. The money stays there until Friday.</p>
          <p data-for="paid"><strong>Paid.</strong> Bola has the 20 USDC. You have a link anyone can check.</p>
        </div>
      </div>
      <div class="land-friday">
        ${[13, 14, 15, 16].map((hour, i) => html`<span class="land-friday-hour" style="--row:${i + 1}" aria-hidden="true">${hourLabel(hour)}</span>`)}
        <span class="land-now" aria-hidden="true"></span>
        <button type="button" class="land-big" data-action="next" data-key="story">
          ${coat('planned', 'Needs your OK', 'Press to approve it')}
          ${coat('approved', html`${tick}Approved`, 'Press to skip to Friday')}
          ${coat('paid', html`${tick}Paid at 2:00 pm`, 'Press to start again', html`<span class="land-stamp">${stamp}</span>`)}
        </button>
      </div>
    </section>

    <section class="land-line">
      <h2>One payment, from Thursday to Friday</h2>
      <ol>
        <li class="land-step-write"><span class="land-bar land-planned">Planned</span>
          <h3>Thursday, you write it</h3><p>Put “Pay Bola 20 USDC” in your Payments calendar, on Friday at 2pm.</p></li>
        <li class="land-step-approve"><span class="land-bar land-approved">${tick}Approved</span>
          <h3>You approve it once</h3><p>Sign with your own Stellar wallet. Usance never holds your key. You can close the page after that, or cancel with the same wallet any time before Friday at 2pm.</p></li>
        <li class="land-step-paid"><span class="land-bar land-paid">${tick}Paid</span>
          <h3>Friday, 2:00 pm, it goes out</h3><p>Bola gets 20 USDC, and you get a link anyone can check.</p></li>
      </ol>
    </section>

    <section class="land-allow">
      <div class="land-allow-words">
        <h2>Your approval covers this payment only</h2>
        <dl>
          <div><dt>Who</dt><dd>Bola</dd></div>
          <div><dt>How much</dt><dd>20 USDC</dd></div>
          <div><dt>When</dt><dd>Friday, 2:00 to 4:00 pm</dd></div>
          <div><dt>How often</dt><dd>Once</dd></div>
        </dl>
        <p>The contract on Stellar checks all four. A different person or a different amount is refused too, because you never approved it.</p>
        <p class="quiet">The links open real attempts on Stellar’s test network. We made them with 0.10 USDC, at other times of day.</p>
      </div>
      <ol class="land-tries">
        ${[['1 pm'], ['2 pm', 'opens'], ['3 pm'], ['4 pm', 'closes']].map(([hour, window], i) => html`<li class="land-try-hour" style="--row:${i + 1}" aria-hidden="true">${hour}${window && html`<strong>${window}</strong>`}</li>`)}
        <li class="land-try land-refused" style="--row:1"><strong>1:30 pm, too early</strong><span>Refused. ${proofLink(proof.early, 'See the early attempt')}</span></li>
        <li class="land-try land-paid" style="--row:2"><strong>${tick}2:00 pm, 20 USDC to Bola</strong><span>Paid. ${proofLink(proof.paid, 'See the payment')}</span></li>
        <li class="land-try land-refused" style="--row:3"><strong>3:00 pm, a second time</strong><span>Refused. ${proofLink(proof.again, 'See the second attempt')}</span></li>
        <li class="land-try land-refused" style="--row:4"><strong>4:30 pm, too late</strong><span>Refused. The time window has closed.</span></li>
      </ol>
    </section>

    <section class="land-who">
      <div>
        <h2>For people who pay others in USDC on agreed dates</h2>
        <p>A client paying a freelancer, say, or a lead paying a small team. The person you pay doesn’t need Usance. They only need a Stellar wallet that can hold USDC.</p>
      </div>
      <a class="land-first land-planned" href="/setup"><strong>Your first payment</strong><span>Use my own calendar</span></a>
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
  for (const link of root.querySelectorAll('.land-own, .land-first')) link.setAttribute('href', me ? '/week' : '/setup');
  root.querySelector('.land-own').textContent = me ? 'Go to your week' : 'Use my own calendar';
  root.querySelector('.land-first span').textContent = me ? 'Go to your week' : 'Use my own calendar';
}

let latest;

export function landing(root, context) {
  const { signal, navigate } = context;
  latest = context;
  // Until the server has answered, assume the demo is open. Starting it checks again.
  const fresh = paint(root, page);
  fill(root, context);
  if (fresh) arrive(root);
  const next = playStory(root, signal);

  onActions(root, signal, {
    next,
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
