import { html } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { cross, down, go, tick } from './icons.js';

// Everything under the example week: the steps, what an approval allows, answers, and the way in.

const steps = [
  {
    title: 'Write it on Thursday',
    text: 'Add “Pay Bola 20 USDC” to your Payments calendar in Google, or press New payment in Usance.',
    look: 'planned',
    picture: html`
      <div class="card">
        <strong>Pay Bola 20 USDC</strong>
        <dl><div><dt>Day</dt><dd>Friday 25 December</dd></div><div><dt>Time</dt><dd>2:00 pm</dd></div><div><dt>Calendar</dt><dd>Payments</dd></div></dl>
      </div>`,
  },
  {
    title: 'Approve it once',
    text: 'You sign with your own Stellar wallet, so Usance never holds your key. After that you can close the page. Until it’s paid, you can cancel with the same wallet.',
    look: 'approved',
    picture: html`
      <div class="card card-list">
        <strong>You approve</strong>
        <dl>${[['Who', 'Bola'], ['How much', '20 USDC'], ['When', 'Friday, 2:00 to 4:00 pm'], ['How many times', 'Once']].map(([name, value], i) => html`
          <div style="--i:${i}"><dt><i>${tick}</i>${name}</dt><dd>${value}</dd></div>`)}</dl>
      </div>`,
  },
  {
    title: 'Bola gets paid on Friday',
    text: 'The money goes out around 2pm, and you get a link that anyone can check.',
    look: 'paid',
    picture: html`
      <div class="card card-route">
        <strong>Pay Bola 20 USDC</strong>
        <div class="route"><span class="look-approved">Approved</span><span class="look-paid">${tick}Paid</span></div>
        <p><span>Thursday</span><span>Friday, 2:00 pm</span></p>
      </div>`,
  },
];

// Real attempts on the test network. `at` is hours after 1 pm.
const tries = [
  { time: '1:30 pm', at: 0.5, what: 'Too early, refused', hash: '66ccdc9e2c1d63736d25d4482803c85648aeafccb9129d390654e7cdd9a2c4b9', link: 'See the early try' },
  { time: '2:00 pm', at: 1, what: 'Bola gets 20 USDC', hash: 'bba4f9a479226691fcd38c9319e1d74fec7b08bbe4e088c16050599cc8d64d8e', link: 'See the payment', paid: true },
  { time: '3:00 pm', at: 2, what: 'A second time, refused', hash: '0f82819989fb8acd966659613010a2cf6fdfc45c120500b72f3813d104dca52d', link: 'See the second try' },
  { time: '4:30 pm', at: 3.5, what: 'Too late, refused' },
];

const answers = [
  ['Is this real money?', 'No. Everything runs on Stellar’s test network with free test money, so you can’t lose anything.'],
  ['Does Usance hold my money?', 'No. It stays in your wallet until the payment goes out. The contract can only send the amount you approved, to the person you approved, in the two hours you approved.'],
  ['What if I don’t have enough when it’s due?', 'Nothing is sent, and the calendar shows “Not paid” with the reason. Our server doesn’t try again. The contract would still accept that payment until its two hours end, so if you no longer want it, wait until then to add money.'],
  ['Can I cancel after I approve?', 'Yes, any time before it’s paid. Press Cancel this payment and sign with the same wallet. Deleting the calendar event only stops our server, so use the button to be sure.'],
  ['Do I need to keep the page open?', 'No. Once you’ve approved, our server sends the payment when it’s due. It reads the calendar event again first, and if you’ve changed the event, it doesn’t pay.'],
  ['What does it cost?', 'Usance charges nothing. Approving one payment took a network fee of 0.12 to 0.16 XLM from the wallet in our tests, and cancelling has a fee too. We pay the fee when the payment goes out.'],
  ['Which wallets can I use?', 'Varial, which used to be called Freighter, xBull or Albedo, set to the test network. The person you pay needs a Stellar wallet that can hold USDC. They don’t need Usance.'],
  ['What can you see in my Google Calendar?', html`Only the calendar we make for you, called “Payments”. We can’t open your other ones. The <a href="/privacy">privacy policy</a> lists what we keep.`],
];

export const more = html`
  <section class="steps">
    <h2>One payment, from Thursday to Friday</h2>
    <ol>${steps.map(({ title, text, look, picture }) => html`
      <li class="step step-${look}" data-plays>
        <div class="step-words"><h3>${title}</h3><p>${text}</p></div>
        <div class="step-picture" aria-hidden="true">${picture}</div>
      </li>`)}</ol>
  </section>

  <section class="allow">
    <div class="allow-words">
      <h2>Your approval covers this payment only</h2>
      <p>The contract on Stellar checks the person, the amount and the time, and it pays once. Anything you didn’t approve is refused.</p>
    </div>
    <div class="slotted" data-plays>
      <p class="slotted-title"><strong>Friday, 2:00 to 4:00 pm</strong> <span>the only time this payment can go out</span></p>
      <div class="slotted-hours" aria-hidden="true">${['1 pm', '2 pm', '3 pm', '4 pm', '5 pm'].map((hour) => html`<span>${hour}</span>`)}</div>
      <ol class="slotted-track">
        <li class="slotted-window" aria-hidden="true"></li>
        <li class="slotted-now" aria-hidden="true"></li>
        ${tries.map(({ time, at, what, hash, link, paid }) => html`
          <li class="try ${paid && 'try-paid'}" style="--at:${at}">
            <span class="try-mark">${paid ? tick : cross}</span>
            <span class="try-time">${time}</span>
            <span class="try-what">${what}</span>
            ${hash && html`<a href="${explorerUrl(hash)}" target="_blank" rel="noopener">${link}<span class="sr-only"> (opens in a new tab)</span></a>`}
          </li>`)}
      </ol>
    </div>
    <p class="quiet">The links open real tries on Stellar’s test network. We made them with 0.10 USDC, at other times of day.</p>
  </section>

  <section class="answers" id="questions">
    <h2 tabindex="-1">Questions and answers</h2>
    <div>${answers.map(([question, answer], i) => html`
      <details ${i === 0 && 'open'}><summary>${question}${down}</summary><p>${answer}</p></details>`)}</div>
  </section>

  <section class="closing">
    <h2>Pay people on the day you agreed</h2>
    <p>For a client paying a freelancer, or a lead paying a small team, in USDC.</p>
    <div class="hero-actions">
      <a class="button button-go" href="/demo"><span data-label>Try it with test money</span>${go}</a>
      <a class="land-own button button-plain" href="/calendar">Use my own calendar</a>
    </div>
  </section>`;

/** Each picture plays once, when it comes into view. Without motion they are simply finished. */
export function playPictures(root, signal) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const watcher = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      target.classList.remove('is-waiting');
      watcher.unobserve(target);
    }
  }, { threshold: 0.45 });
  for (const part of root.querySelectorAll('[data-plays]')) {
    if (part.getBoundingClientRect().top < innerHeight) continue; // already seen
    part.classList.add('is-waiting');
    watcher.observe(part);
  }
  signal.addEventListener('abort', () => watcher.disconnect());
}
