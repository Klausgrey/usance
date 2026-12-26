import { api, isSample } from '../api/index.js';
import { problemText } from '../lib/copy.js';
import { HOUR, addDays, dateKey, startOfWeek, weekTitle } from '../lib/dates.js';
import { onActions, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { calendar } from './calendar.js';
import { arrow } from './icons.js';

/** An example week with one payment in each state. Bola's, on Friday at 2 pm, is the one in the headline. */
function example() {
  const today = new Date();
  const friday = addDays(today, ((5 - today.getDay() + 7) % 7) || 7);
  const start = startOfWeek(friday);
  const on = (day, hour, name, amount, status, reason = null) => {
    const dueAt = addDays(start, day);
    dueAt.setHours(hour, 0, 0, 0);
    return {
      name, amount, asset: 'USDC', status, reason,
      dueAt: dueAt.toISOString(), paidAt: dueAt.toISOString(), expiresAt: new Date(dueAt.getTime() + 2 * HOUR).toISOString(),
    };
  };
  return {
    start,
    friday: dateKey(addDays(start, 4)),
    payments: [
      on(0, 12, 'Ada', '45', 'paid'),
      on(1, 15, 'Chidi', '15', 'paid'),
      on(2, 13, 'Tunde', '120', 'not_paid', { code: 'low_balance' }),
      on(3, 12, 'Ada', '25', 'approved'),
      on(4, 14, 'Bola', '20', 'planned'),
    ],
  };
}

export function landing(root, { config, me, signal, navigate }) {
  const { start, friday, payments } = example();
  // Until the server has answered, assume the demo is open. Starting it checks again.
  const { available, reason, asset } = config?.demo ?? { available: true };
  const working = isSample
    ? 'Shows the steps with sample data for now. Nothing is sent.'
    : `Sends 0.10 ${asset ? `test ${asset}` : 'in test money'} on Stellar’s test network. No login and no wallet needed.`;
  const note = available ? working : problemText(reason);

  paint(root, html`
    <section class="stage">
      <h1>Write it in your calendar. It gets paid.</h1>
      <p class="lead-text">Add “Pay Bola 20 USDC” to Friday at 2pm. Approve it once, and the money goes out around 2pm.</p>
      <div class="lead-actions">
        <button type="button" class="button" data-action="demo" ${!available && html`aria-disabled="true" aria-describedby="demo-note"`}>Try it with test money</button>
        <a class="button button-plain" href="${me ? '/week' : '/setup'}">${me ? 'Go to your week' : 'Use my own calendar'}</a>
      </div>
      <p class="stage-note" id="demo-note">${note}</p>
      <p class="problem" id="demo-problem" role="alert"></p>
    </section>
    <div class="showcase">
      <div class="window">
        <div class="toolbar"><p class="toolbar-title">${weekTitle(start)}</p></div>
        ${calendar({ start, payments, picture: true, range: [11, 18], day: friday })}
      </div>
      <p class="note note-paid" aria-hidden="true">Green means it’s paid, with a public link${arrow}</p>
      <p class="note note-write" aria-hidden="true">You write this. Then you approve it once${arrow}</p>
    </div>
    <section class="how">
      <h2>How it works</h2>
      <ol>
        <li><h3>Write it</h3><p>Add an event to your Payments calendar with a name, an amount and a time.</p><p class="typed">Pay Bola 20 USDC</p></li>
        <li><h3>Approve it once</h3><p>Sign with your own Stellar wallet. Usance never holds your key.</p></li>
        <li><h3>It gets paid</h3><p>The money goes out at the time you wrote, and you get a link anyone can check.</p></li>
      </ol>
    </section>
    <section class="promise">
      <h2>What your approval allows</h2>
      <div>
        <p>After you sign, one person can be paid one amount, once. It can’t go out before the time you wrote, or more than two hours after it. If you change your mind, cancel with the same wallet before the time comes.</p>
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
