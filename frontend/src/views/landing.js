import { api, isSample } from '../api/index.js';
import { problemText } from '../lib/copy.js';
import { HOUR, addDays, startOfWeek } from '../lib/dates.js';
import { onActions, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { calendar } from './calendar.js';

/** The example in the headline: Bola, 20 USDC, next Friday at 2 pm. */
function example() {
  const today = new Date();
  const friday = addDays(today, ((5 - today.getDay() + 7) % 7) || 7);
  friday.setHours(14, 0, 0, 0);
  const payment = {
    name: 'Bola', amount: '20', asset: 'USDC', status: 'planned',
    dueAt: friday.toISOString(), expiresAt: new Date(friday.getTime() + 2 * HOUR).toISOString(),
  };
  return { start: startOfWeek(friday), payment };
}

export function landing(root, { config, me, signal, navigate }) {
  const { start, payment } = example();
  const { available, reason, asset } = config.demo;
  const working = isSample
    ? 'Shows the steps with sample data for now. Nothing is sent.'
    : `Sends 0.10 test ${asset} on Stellar’s test network. No login and no wallet needed.`;
  const note = available ? working : problemText(reason);
  const lead = html`
    <h1>Write it in your calendar. It gets paid.</h1>
    <p class="lead-text">Add “Pay Bola 20 USDC” to Friday at 2pm. Approve it once, and the money goes out around 2pm.</p>
    <div class="lead-actions">
      <button type="button" class="button" data-action="demo" ${!available && html`aria-disabled="true" aria-describedby="demo-note"`}>Try it with test money</button>
      <a class="text-button" href="${me ? '/week' : '/setup'}">${me ? 'Go to your week' : 'Use my own calendar'}</a>
    </div>
    <p class="quiet" id="demo-note">${note}</p>
    <p class="problem" id="demo-problem" role="alert"></p>`;

  paint(root, html`
    ${calendar({ start, payments: [payment], lead, picture: true, range: [9, 18], day: null })}
    <section class="promise">
      <h2>What your approval allows</h2>
      <div>
        <p>You sign once, with your own Stellar wallet. After that, one person can be paid one amount, once. It can’t go out before the time you wrote, or more than two hours after it.</p>
        <p>Usance never holds your key. If you change your mind, cancel with the same wallet before the time comes.</p>
        <p>It’s for people who pay others in USDC on agreed dates, like a client paying a freelancer or a lead paying a small team. The person you pay only needs a Stellar wallet that can hold USDC.</p>
      </div>
    </section>`);

  onActions(root, signal, {
    demo: async (button) => {
      const problem = root.querySelector('#demo-problem');
      problem.textContent = '';
      try {
        const demo = await whileBusy(button, 'Writing the event…', () => api.startDemo());
        if (!signal.aborted) navigate(`/demo/${demo.id}`);
      } catch (error) {
        problem.textContent = problemText(error);
      }
    },
  });
}
