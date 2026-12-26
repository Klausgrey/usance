import { addDays, dateKey, dayNumber, isSameDay, longDate, monthName, monthTitle, shortTime, shortWeekday, startOfMonth, startOfWeek } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { showAmount } from '../lib/money.js';
import { lookOf, statusIcon, statusLine } from './block.js';
import { back, forward, plus } from './icons.js';

const SHOWN = 3; // payments that fit in one day. The rest are behind "2 more"

/** Whole weeks, Monday first, that cover the month around `date`. */
export function monthRange(date) {
  const first = startOfMonth(date);
  const from = startOfWeek(first);
  let to = addDays(from, 28);
  while (to.getMonth() === first.getMonth()) to = addDays(to, 7);
  return { from, to };
}

const daysBetween = ({ from, to }) => Array.from({ length: Math.round((to - from) / 864e5) }, (_, i) => addDays(from, i));
const startOfToday = () => new Date(new Date().setHours(0, 0, 0, 0));
const byTime = (a, b) => new Date(a.dueAt) - new Date(b.dueAt);

const chip = (payment, selectedId, inList = false) => html`<button type="button" class="chip look-${lookOf(payment)}" data-action="open" data-id="${payment.id}" data-key="${inList ? 'row' : 'block'}-${payment.id}" aria-pressed="${payment.id === selectedId ? 'true' : 'false'}">
  <span class="chip-top">${statusIcon(payment)}<span class="chip-name">${payment.name}</span> <span class="chip-amount">${showAmount(payment.amount)}<span class="chip-unit"> ${payment.asset}</span></span>
    <span class="chip-time">${shortTime(payment.dueAt)}</span></span>
  ${payment.note && html`<span class="chip-note">${payment.note}</span>`}
  ${inList ? html`<span class="chip-status">${statusLine(payment)}</span>` : html`<span class="sr-only">${statusLine(payment)}</span>`}</button>`;

/** What fits in one day. `firstId` is always among them. */
function fitting(due, firstId) {
  if (due.length <= SHOWN) return due;
  const first = due.find((p) => p.id === firstId);
  return first ? [first, ...due.filter((p) => p !== first)].slice(0, SHOWN - 1).toSorted(byTime) : due.slice(0, SHOWN - 1);
}

/** The month. A day is one large button for a new payment, unless `canAdd` is false, and its payments sit on top of it. */
export function month({ date, payments, selectedId, newDay, firstId, path = '/calendar', canAdd = true }) {
  const range = monthRange(date);
  const days = daysBetween(range);
  const inMonth = (day) => day.getMonth() === new Date(date).getMonth();
  return html`<div class="month" style="--weeks:${days.length / 7}">
    <div class="month-head" aria-hidden="true">${days.slice(0, 7).map((day) => html`<span>${shortWeekday(day)}</span>`)}</div>
    <ol class="month-days">${days.map((day) => {
      const due = payments.filter((p) => isSameDay(p.dueAt, day)).toSorted(byTime);
      const shown = fitting(due, firstId);
      const key = dateKey(day);
      const past = day < startOfToday();
      const number = html`<time datetime="${key}">${dayNumber(day)}${day.getDate() === 1 && html` <span>${monthName(day)}</span>`}</time>`;
      return html`<li class="date${!inMonth(day) && ' date-other'}${past && ' date-past'}${isSameDay(day, Date.now()) && ' date-today'}${key === newDay && ' date-new'}">
        ${past || !canAdd ? number : html`<button type="button" class="date-add" data-action="new" data-day="${key}" data-key="new-${key}" aria-label="New payment on ${longDate(day)}">${number}${plus}</button>`}
        ${due.length > 0 && html`<ul aria-label="${longDate(day)}">${shown.map((p) => html`<li>${chip(p, selectedId)}</li>`)}
          ${due.length > shown.length && html`<li><a class="more-link" href="${path}?view=week&date=${key}">${due.length - shown.length} more</a></li>`}</ul>`}</li>`;
    })}</ol></div>`;
}

/** The same month on a phone: only the days with something on them. */
export function agenda({ date, payments, selectedId }) {
  const days = daysBetween(monthRange(date)).filter((day) => day.getMonth() === new Date(date).getMonth())
    .map((day) => ({ day, due: payments.filter((p) => isSameDay(p.dueAt, day)).toSorted(byTime) }))
    .filter(({ due }) => due.length);
  return html`<div class="agenda">${days.length === 0 && html`<p class="quiet">Nothing planned in ${monthTitle(date)}.</p>`}
    ${days.map(({ day, due }) => html`<section class="${isSameDay(day, Date.now()) && 'date-today'}"><h2><span>${shortWeekday(day)}</span> <strong>${dayNumber(day)}</strong><span class="sr-only">, ${longDate(day)}</span></h2>
      <ul>${due.map((p) => html`<li>${chip(p, selectedId, true)}</li>`)}</ul></section>`)}</div>`;
}

/** The small month in the side panel. It moves on its own, and pressing a day shows its week. */
export function smallMonth({ date, shown, path = '/calendar' }) {
  const days = daysBetween(monthRange(date));
  const isShown = (day) => day >= shown.from && day < shown.to;
  return html`<div class="small-head"><h2>${monthTitle(date)}</h2>
      <button type="button" class="step-link" data-action="small" data-by="-1" data-key="small-back" aria-label="Earlier month">${back}</button>
      <button type="button" class="step-link" data-action="small" data-by="1" data-key="small-next" aria-label="Later month">${forward}</button></div>
    <div class="small-days"><div aria-hidden="true">${days.slice(0, 7).map((day) => html`<span>${shortWeekday(day)[0]}</span>`)}</div>
      ${days.map((day) => html`<a href="${path}?view=week&date=${dateKey(day)}" class="${day.getMonth() !== new Date(date).getMonth() && 'small-other'}${isSameDay(day, Date.now()) && ' small-today'}${isShown(day) && ' small-shown'}" aria-label="Week of ${longDate(day)}">${dayNumber(day)}</a>`)}</div>`;
}
