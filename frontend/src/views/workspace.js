// What the signed in calendar and the demo calendar share: dates in the address, the toolbar, and a panel that floats beside a payment.
import { addDays, addMonths, dateKey, monthTitle, startOfMonth, startOfWeek, weekTitle } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { back, forward } from './icons.js';
import { monthRange } from './month.js';

export const onPhone = () => window.matchMedia('(max-width: 859px)').matches;
const EDGE = 12; // space kept between the open payment, its block and the window

/** Which dates to show, from `?view=week&date=2026-12-26`. Null if the date makes no sense. */
export function readView(query) {
  const asked = /^\d{4}-\d{2}-\d{2}$/.test(query.get('date')) ? new Date(`${query.get('date')}T12:00`) : new Date();
  if (Number.isNaN(asked.getTime())) return null;
  const isWeek = query.get('view') === 'week';
  const range = isWeek ? { from: startOfWeek(asked), to: addDays(startOfWeek(asked), 7) } : monthRange(asked);
  const today = new Date();
  const hasToday = isWeek ? today >= range.from && today < range.to : startOfMonth(today).getTime() === startOfMonth(asked).getTime();
  return { asked, isWeek, range, hasToday };
}

/** `path` is the page the links stay on. `extra` sits before Month and Week. `today` is where Today goes, if not to the page itself. */
export function toolbar({ asked, isWeek, range, hasToday }, path, extra, today = `${path}${isWeek ? '?view=week' : ''}`) {
  const step = (by) => `${path}?${isWeek ? 'view=week&' : ''}date=${dateKey(isWeek ? addDays(range.from, 7 * by) : addMonths(asked, by))}`;
  return html`<div class="toolbar">
    <h1 class="toolbar-title">${isWeek ? weekTitle(range.from) : monthTitle(asked)}</h1>
    <nav class="week-nav" aria-label="Dates">
      <a class="today-link" href="${today}" ${hasToday && html`aria-current="date"`}>Today</a>
      <a class="step-link" href="${step(-1)}" aria-label="Earlier ${isWeek ? 'week' : 'month'}">${back}</a>
      <a class="step-link" href="${step(1)}" aria-label="Later ${isWeek ? 'week' : 'month'}">${forward}</a>
    </nav>
    ${extra}
    <nav class="views" aria-label="View">
      <a href="${path}?date=${dateKey(asked)}" ${!isWeek && html`aria-current="page"`}>Month</a>
      <a href="${path}?view=week&date=${dateKey(isWeek || !hasToday ? asked : new Date())}" ${isWeek && html`aria-current="page"`}>Week</a>
    </nav>
  </div>`;
}

/** Puts the panel next to what opened it, on the side with room, and makes it grow from there. `stay` keeps its height on the page if it still fits. */
export function placeBeside(side, target, stay) {
  if (!target || getComputedStyle(side).position !== 'absolute') return;
  const area = side.parentElement.getBoundingClientRect();
  const from = target.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = side;
  const fitsRight = from.right + EDGE + width + EDGE <= area.right;
  const left = fitsRight ? from.right + EDGE : Math.max(area.left + EDGE, from.left - EDGE - width);
  const wanted = stay ? side.getBoundingClientRect().top : from.top;
  const top = Math.max(EDGE, area.top, Math.min(wanted, window.innerHeight - height - EDGE));
  side.style.left = `${left - area.left}px`;
  side.style.top = `${top - area.top}px`;
  side.style.transformOrigin = `${fitsRight ? 'left' : 'right'} ${from.top + Math.min(from.height / 2, 40) - top}px`;
}
