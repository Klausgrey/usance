import { addDays, dateKey, dayNumber, hourLabel, isSameDay, longDate, shortWeekday, weekday, zoneName } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { block } from './block.js';

const ROW = 60; // height of one hour, in pixels
const BLOCK = 124; // height of one payment block
const GAP = 4;

const hourOf = (date) => {
  const d = new Date(date);
  return d.getHours() + d.getMinutes() / 60;
};

/** Office hours, stretched to fit any payment outside them. */
function hoursFor(payments, [from, to]) {
  const hours = payments.map((p) => hourOf(p.dueAt));
  return [
    Math.floor(Math.min(from, ...hours)),
    Math.min(24, Math.ceil(Math.max(to, ...hours.map((h) => h + 1)))),
  ];
}

/** Puts blocks at their time. If two would overlap, the later one moves down. */
function place(payments, firstHour) {
  let free = 0;
  return payments
    .toSorted((a, b) => new Date(a.dueAt) - new Date(b.dueAt))
    .map((payment) => {
      const top = Math.max(Math.round((hourOf(payment.dueAt) - firstHour) * ROW), free);
      free = top + BLOCK + GAP;
      return { payment, top };
    });
}

/**
 * The week. On a narrow space it shows one day at a time, picked with the day buttons.
 * `lead` is content that takes the place of Monday to Thursday, for the landing page.
 */
export function calendar({ start, payments, day, selectedId, landedId, lead, picture = false, range = [8, 18] }) {
  const [first, last] = hoursFor(payments, range);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return {
      date,
      key: dateKey(date),
      today: isSameDay(date, Date.now()),
      placed: place(payments.filter((p) => isSameDay(p.dueAt, date)), first),
    };
  });
  const bottom = Math.max(0, ...days.flatMap((d) => d.placed.map(({ top }) => top + BLOCK + GAP)));
  const height = Math.max((last - first) * ROW, bottom);
  const rows = Math.ceil(height / ROW);

  return html`
    <div class="week${lead && ' week-with-lead'}">
      ${!lead && html`<div class="day-picker" role="group" aria-label="Choose a day">
        ${days.map((d) => html`<button type="button" data-action="day" data-day="${d.key}" data-key="day-${d.key}"
          aria-pressed="${d.key === day ? 'true' : 'false'}" aria-label="${longDate(d.date)}, ${d.placed.length === 1 ? '1 payment' : `${d.placed.length} payments`}">
          <span>${shortWeekday(d.date)}</span><strong>${dayNumber(d.date)}</strong>
          <i class="${d.placed.length ? 'has-payments' : ''}"></i></button>`)}
      </div>`}
      <div class="week-head" aria-hidden="true">
        ${days.map((d) => html`<div class="${d.today ? 'today' : ''}"><span>${shortWeekday(d.date)}</span> <strong>${dayNumber(d.date)}</strong></div>`)}
      </div>
      <div class="week-body" style="--height:${height}px;--row:${ROW}px">
        <div class="hours" aria-hidden="true">
          ${Array.from({ length: rows }, (_, i) => html`<div>${first + i < 24 && html`<span>${hourLabel(first + i)}</span>`}</div>`)}
        </div>
        ${lead && html`<div class="lead">${lead}</div>`}
        ${days.map((d) => html`<section class="day${d.key === day && ' day-shown'}" aria-label="${longDate(d.date)}" ${lead && !d.placed.length && html`aria-hidden="true"`}>
          <h3 class="day-title">${longDate(d.date)}</h3>
          <ul>${d.placed.map(({ payment, top }) => html`<li style="--top:${top}px">
            ${block(payment, { selected: Boolean(selectedId) && payment.id === selectedId, landed: Boolean(landedId) && payment.id === landedId, picture })}</li>`)}</ul>
          ${d.placed.length === 0 && !lead && html`<p class="day-empty">Nothing to pay on ${weekday(d.date)}.</p>`}
        </section>`)}
      </div>
      <p class="zone">Times are in ${zoneName()}.</p>
    </div>`;
}

/** A few hours either side of one payment, so a demo at 3 am doesn't show an empty day. */
export function rangeAround(date) {
  const hour = new Date(date).getHours();
  return [Math.max(0, hour - 1), Math.min(24, hour + 4)];
}

