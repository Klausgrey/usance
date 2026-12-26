import { dateKey, longDate, time } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { isAmount, showAmount } from '../lib/money.js';
import { closeButton } from './panel.js';
import { personFields, personProblems } from './person.js';

export const NEW = 'new'; // "Someone new" in the list of people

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

/** Who to pay: someone saved, or a new person written right here. It has its own slot, so saving them keeps the rest of the form. */
export function who({ people, person }) {
  if (!people.length) return html`<fieldset class="who"><legend>Who</legend><input type="hidden" name="person" value="${NEW}"><div class="who-new">${personFields}</div></fieldset>`;
  const choice = (value, label) => html`<label><input type="radio" name="person" value="${value}" aria-describedby="person-problem" ${value === person && html`checked`}><span>${label}</span></label>`;
  return html`<fieldset class="who"><legend>Who</legend>
    <div class="choices">${people.map((p) => choice(p.id, p.name))}${choice(NEW, 'Someone new')}</div>
    <p class="problem" id="person-problem"></p>
    <div class="who-new">${personFields}</div></fieldset>`;
}

/** New payment: who, how much, when. It becomes an event in the Payments calendar. */
export const compose = ({ at }) => html`${closeButton}
  <h2 id="panel-title" tabindex="-1" data-key="panel-title">New payment</h2>
  <form id="new-payment" novalidate>
    <div class="who-slot"></div>
    <div class="field"><label for="amount">How much</label>
      <div class="with-unit"><input id="amount" name="amount" inputmode="decimal" autocomplete="off" maxlength="17" placeholder="0" aria-describedby="amount-problem"><span>USDC</span></div>
      <p class="problem" id="amount-problem"></p></div>
    <div class="when"><div class="field"><label for="day">Day</label><input id="day" name="day" type="date" value="${dateKey(at)}" min="${dateKey(new Date())}" aria-describedby="when-problem"></div>
      <div class="field"><label for="time">Time</label><input id="time" name="time" type="time" value="${clock(at)}" aria-describedby="when-problem"></div>
      <p class="problem" id="when-problem"></p></div>
    <p class="written"></p>
    <button class="button">Add to calendar</button>
    <p class="problem" id="panel-problem" role="alert"></p></form>`;

/** Reads the form. Answers the payment to write, or what to fix, by field. */
export function readForm(form, people) {
  const { person, amount, day, time: at, name, address } = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  const isNew = person === NEW;
  const chosen = isNew ? { name, address } : people.find((p) => p.id === person);
  const dueAt = new Date(`${day}T${at}`);
  const problems = {
    person: chosen ? '' : 'Choose who to pay.',
    ...(isNew ? personProblems(chosen) : { name: '', address: '' }),
    amount: isAmount(amount) ? '' : 'Write an amount above zero.',
    when: Number.isNaN(dueAt.getTime()) ? 'Choose a day and a time.' : dueAt <= Date.now() ? 'That time has passed. Choose a later one.' : '',
  };
  return { chosen, isNew, amount, dueAt, problems };
}

/** Says what will be written, once there is enough to say. */
export const written = ({ chosen, amount, dueAt, problems }) => (Object.values(problems).some(Boolean)
  ? html`This goes into your Payments calendar. Nothing is paid until you approve it.`
  : html`Writes <strong>Pay ${chosen.name} ${showAmount(amount)} USDC</strong> on ${longDate(dueAt)} at ${time(dueAt)}. You approve it next.`);
