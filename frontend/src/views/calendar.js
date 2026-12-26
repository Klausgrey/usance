import { HOUR, MINUTE, addDays, dateKey, dayNumber, hourLabel, isSameDay, longDate, shortWeekday, weekday, zoneName } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { block } from './block.js';

export const ROW = 60; // height of one hour, in pixels

const hourOf = (date) => {
  const d = new Date(date);
  return d.getHours() + d.getMinutes() / 60;
};

/** Office hours, stretched to fit any payment outside them. */
function hoursFor(payments, [from, to]) {
  const hours = payments.map((p) => hourOf(p.dueAt));
  return [
    Math.floor(Math.min(from, ...hours)),
    Math.min(24, Math.ceil(Math.max(to, ...hours.map((h) => h + 2)))),
  ];
}

/**
 * Puts each payment at its time, as long as the window it can be paid in (two hours).
 * Payments less than an hour apart share the width. Otherwise the earlier one ends where the next starts.
 */
function place(payments) {
  const groups = [];
  for (const payment of payments.toSorted((a, b) => new Date(a.dueAt) - new Date(b.dueAt))) {
    const from = hourOf(payment.dueAt);
    const group = groups.at(-1);
    const item = { payment, from, to: from + (new Date(payment.expiresAt) - new Date(payment.dueAt)) / HOUR };
    if (group && from - group.at(-1).from < 1) group.push(item);
    else groups.push([item]);
  }
  return groups.flatMap((group, i) => group.map((item, lane) => ({
    ...item,
    to: Math.min(item.to, groups[i + 1]?.[0].from ?? Infinity),
    lane,
    lanes: group.length,
  })));
}

/** The line across today at the current time. It moves every five minutes, so the week isn't redrawn all the time. */
function nowLine(first, last) {
  const now = hourOf(Math.floor(Date.now() / (5 * MINUTE)) * 5 * MINUTE);
  return now >= first && now < last && html`<div class="now" style="--top:${Math.round((now - first) * ROW)}px" aria-hidden="true"></div>`;
}

/** The week. On a narrow space it shows one day at a time, picked with the day buttons. */
export function calendar({ start, payments, day, selectedId, landedId, range = [8, 18] }) {
  const [first, last] = hoursFor(payments, range);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return {
      date,
      key: dateKey(date),
      today: isSameDay(date, Date.now()),
      placed: place(payments.filter((p) => isSameDay(p.dueAt, date))),
    };
  });
  const end = Math.max(last, ...days.flatMap((d) => d.placed.map(({ to }) => to)));
  const rows = Math.ceil(end - first);
  const slot = ({ from, to, lane, lanes }) => `--top:${Math.round((from - first) * ROW)}px;--tall:${Math.round((to - from) * ROW)}px;--lane:${lane};--lanes:${lanes}`;

  return html`
    <div class="week">
      <div class="day-picker" role="group" aria-label="Choose a day">
        ${days.map((d) => html`<button type="button" class="${d.today && 'today'}" data-action="day" data-day="${d.key}" data-key="day-${d.key}"
          aria-pressed="${d.key === day ? 'true' : 'false'}" aria-label="${longDate(d.date)}, ${d.placed.length === 1 ? '1 payment' : `${d.placed.length} payments`}">
          <span>${shortWeekday(d.date)}</span><strong>${dayNumber(d.date)}</strong>
          <i class="${d.placed.length > 0 && 'has-payments'}"></i></button>`)}
      </div>
      <div class="week-head" aria-hidden="true">
        ${days.map((d) => html`<div class="${d.today && 'today'}${d.key === day && ' head-shown'}"><span>${shortWeekday(d.date)}</span> <strong>${dayNumber(d.date)}</strong></div>`)}
      </div>
      <div class="week-body" data-first="${first}" style="--height:${rows * ROW}px;--row:${ROW}px">
        <div class="hours" aria-hidden="true">
          ${Array.from({ length: rows }, (_, i) => html`<div>${first + i < 24 && html`<span>${hourLabel(first + i)}</span>`}</div>`)}
        </div>
        ${days.map((d) => html`<section class="day${d.key === day && ' day-shown'}${d.today && ' day-today'}" data-day="${d.key}" data-key="column-${d.key}" aria-label="${longDate(d.date)}">
          <h3 class="sr-only">${longDate(d.date)}</h3>
          ${d.today && nowLine(first, last)}
          <ul>${d.placed.map((item) => html`<li style="${slot(item)}">
            ${block(item.payment, { selected: item.payment.id === selectedId, landed: item.payment.id === landedId })}</li>`)}</ul>
          ${d.placed.length === 0 && html`<p class="day-empty">Nothing to pay on ${weekday(d.date)}.</p>`}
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
