import { api, isSample } from '../api/index.js';
import { problemText, statusWord } from '../lib/copy.js';
import { dateKey, startOfWeek, weekTitle } from '../lib/dates.js';
import { announce, onActions, repeat, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { calendar, rangeAround } from './calendar.js';
import { panel } from './panel.js';

const FINAL = ['paid', 'not_paid', 'missed', 'cancelled'];

/** The judge demo: one sample payment, from calendar event to paid, with our own test wallet. */
export async function demo(root, { params, signal, navigate }) {
  let payment = await api.getDemo(params.id);
  if (signal.aborted) return;
  let landedId = null;

  paint(root, html`
    <div class="page-top"><h1>Test payment</h1>
      <p>This sample uses our test wallet and a sample calendar event. With your own wallet, we never see your key.</p>
    </div>
    <div class="window">
      <div class="toolbar"><p class="toolbar-title">${weekTitle(startOfWeek(payment.dueAt))}</p></div>
      <div class="workspace workspace-demo"><div class="workspace-week"></div><aside class="panel" aria-labelledby="panel-title"></aside></div>
    </div>`);
  const week = root.querySelector('.workspace-week');
  const side = root.querySelector('.panel');

  const draw = () => {
    paint(week, calendar({
      start: startOfWeek(payment.dueAt), payments: [payment], day: dateKey(payment.dueAt),
      selectedId: payment.id, landedId, range: rangeAround(payment.dueAt),
    }));
    paint(side, html`${panel(payment, { isDemo: true, isSample })}
      ${payment.asset === 'XLM' && html`<p class="quiet">This is a local run, so it pays in test XLM instead of USDC.</p>`}
      ${FINAL.includes(payment.status) && html`<p><button type="button" class="button button-plain" data-action="again" data-key="again">Try another payment</button></p>`}`);
  };

  const update = (next) => {
    if (signal.aborted) return;
    if (next.status !== payment.status) {
      landedId = next.status === 'paid' ? next.id : null;
      announce(`${statusWord[next.status]}: ${next.name}, ${next.amount} ${next.asset}`);
    }
    payment = next;
    draw();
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
