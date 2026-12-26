import { dateKey, longDate, time } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { isAmount, showAmount } from '../lib/money.js';
import { cross } from './icons.js';

/** A sensible first time: two in the afternoon, or the next full hour if that has gone. */
export function firstTime(day, hour) {
  const date = new Date(`${day}T00:00`);
  date.setHours(hour ?? 14);
  if (date > Date.now()) return date;
  const next = new Date();
  next.setHours(next.getHours() + 1, 0, 0, 0);
  return next;
}

const clock = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/** New payment: who, how much, when. It becomes an event in the Payments calendar. */
export function compose({ people, person, at }) {
  const close = html`<button type="button" class="panel-close" data-action="close" data-key="close" aria-label="Close">${cross}</button>
    <h2 id="panel-title" tabindex="-1" data-key="panel-title">New payment</h2>`;
  if (!people.length) return html`${close}<p>First save the person you want to pay, with their Stellar address.</p><p><a class="button" href="/setup">Add a person</a></p>`;
  return html`${close}<form id="new-payment" novalidate>
    <fieldset class="who"><legend>Who</legend><div>${people.map((p) => html`<label><input type="radio" name="person" value="${p.id}" ${p.id === person && html`checked`}><span>${p.name}</span></label>`)}</div>
      <p class="problem" id="person-problem"></p></fieldset>
    <div class="field"><label for="amount">How much</label>
      <div class="with-unit"><input id="amount" name="amount" inputmode="decimal" autocomplete="off" maxlength="17" placeholder="0" aria-describedby="amount-problem"><span>USDC</span></div>
      <p class="problem" id="amount-problem"></p></div>
    <div class="when"><div class="field"><label for="day">Day</label><input id="day" name="day" type="date" value="${dateKey(at)}" min="${dateKey(new Date())}" aria-describedby="when-problem"></div>
      <div class="field"><label for="time">Time</label><input id="time" name="time" type="time" value="${clock(at)}" aria-describedby="when-problem"></div>
      <p class="problem" id="when-problem"></p></div>
    <p class="written"></p>
    <button class="button">Add to calendar</button>
    <p class="problem" id="panel-problem" role="alert"></p></form>`;
}

/** Reads the form. Answers the payment to write, or what to fix, by field. */
export function readForm(form, people) {
  const { person, amount, day, time: at } = Object.fromEntries(new FormData(form));
  const who = people.find((p) => p.id === person);
  const dueAt = new Date(`${day}T${at}`);
  const problems = {
    person: who ? '' : 'Choose who to pay.',
    amount: isAmount(amount.trim()) ? '' : 'Write an amount above zero, like 20.',
    when: Number.isNaN(dueAt.getTime()) ? 'Choose a day and a time.' : dueAt <= Date.now() ? 'That time has passed. Choose a later one.' : '',
  };
  return { who, amount: amount.trim(), dueAt, problems, isReady: !Object.values(problems).some(Boolean) };
}

/** Says what will be written, once there is enough to say. */
export const written = ({ who, amount, dueAt, isReady }) => (isReady
  ? html`Writes <strong>Pay ${who.name} ${showAmount(amount)} USDC</strong> on ${longDate(dueAt)} at ${time(dueAt)}. You approve it next.`
  : html`This goes into your Payments calendar. Nothing is paid until you approve it.`);
