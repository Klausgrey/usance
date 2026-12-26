import { dateKey, longDate, time } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { isAmount, showAmount } from '../lib/money.js';
import { closeButton } from './panel.js';
import { noteField, personFields, personProblems } from './person.js';

export const NEW = 'new'; // stands for a person who isn't saved yet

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

/** Who to pay: someone saved, or a new person written right here. It has its own slot, so changing it keeps the rest of the form. */
export function who({ people, person }) {
  const isNew = person === NEW || !people.length;
  const other = isNew
    ? html`<button type="button" class="text-button" data-action="saved-person" data-key="saved-person">Choose someone saved</button>`
    : html`<button type="button" class="text-button" data-action="new-person" data-key="new-person">Add a person</button>`;
  return html`<div class="who" role="group" aria-labelledby="who-title">
    <div class="who-top"><span id="who-title">Who</span>${people.length > 0 && other}</div>
    ${isNew
      ? html`<input type="hidden" name="person" value="${NEW}"><div class="who-new">${personFields}</div>`
      : html`<div class="choices">${people.map((p) => html`<label><input type="radio" name="person" value="${p.id}" aria-describedby="person-problem" ${p.id === person && html`checked`}><span>${p.name}</span></label>`)}</div>
        <p class="problem" id="person-problem"></p>`}</div>`;
}

/** The day and the time. `last` is the latest day that can be picked. */
export const whenFields = (at, last) => html`<div class="when"><div class="field"><label for="day">Day</label><input id="day" name="day" type="date" value="${dateKey(at)}" min="${dateKey(new Date())}" ${last && html`max="${dateKey(last)}"`} aria-describedby="when-problem"></div>
      <div class="field"><label for="time">Time</label><input id="time" name="time" type="time" value="${clock(at)}" aria-describedby="when-problem"></div>
      <p class="problem" id="when-problem"></p></div>`;

/** What is wrong with a picked time, or nothing. */
export const whenProblem = (dueAt) => (Number.isNaN(dueAt.getTime()) ? 'Choose a day and a time.' : dueAt <= Date.now() ? 'That time has passed. Choose a later one.' : '');

/** New payment: who, how much, what for, when. It becomes an event in the Payments calendar. */
export const compose = ({ at }) => html`${closeButton}
  <h2 id="panel-title" tabindex="-1" data-key="panel-title">New payment</h2>
  <form id="new-payment" novalidate>
    <div class="who-slot"></div>
    <div class="field"><label for="amount">How much</label>
      <div class="with-unit"><input id="amount" name="amount" inputmode="decimal" autocomplete="off" maxlength="17" placeholder="0" aria-describedby="amount-problem"><span>USDC</span></div>
      <p class="problem" id="amount-problem"></p></div>
    ${noteField()}
    ${whenFields(at)}
    <p class="written"></p>
    <button class="button">Add to calendar</button>
    <p class="problem" id="panel-problem" role="alert"></p></form>`;

/** Reads the form. Answers the payment to write, or what to fix, by field. */
export function readForm(form, people) {
  const { person, amount, note, day, time: at, name, address } = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  const isNew = person === NEW;
  const chosen = isNew ? { name, address } : people.find((p) => p.id === person);
  const dueAt = new Date(`${day}T${at}`);
  const problems = {
    person: chosen ? '' : 'Choose who to pay.',
    ...(isNew ? personProblems(chosen) : { name: '', address: '' }),
    amount: isAmount(amount) ? '' : 'Write an amount above zero.',
    when: whenProblem(dueAt),
  };
  return { chosen, isNew, amount, note, dueAt, problems };
}

/** Says what will be written, once there is enough to say. */
export const written = ({ chosen, amount, dueAt, problems }) => (Object.values(problems).some(Boolean)
  ? html`This goes into your Payments calendar. Nothing is paid until you approve it.`
  : html`Writes <strong>Pay ${chosen.name} ${showAmount(amount)} USDC</strong> on ${longDate(dueAt)} at ${time(dueAt)}. You approve it next.`);
