// Everything on the page is shown in the visitor's own time zone.
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const format = (options) => {
  const formatter = new Intl.DateTimeFormat('en-GB', options);
  return (date) => formatter.format(new Date(date));
};

export const weekday = format({ weekday: 'long' });
export const shortWeekday = format({ weekday: 'short' });
export const dayNumber = format({ day: 'numeric' });
export const longDate = format({ weekday: 'long', day: 'numeric', month: 'long' });
export const monthName = format({ month: 'short' });
export const monthTitle = format({ month: 'long', year: 'numeric' });
const dayMonth = format({ day: 'numeric', month: 'long' });
const clock = format({ hour: 'numeric', minute: '2-digit', hour12: true });

export const time = (date) => clock(date).replace(/^0:/, '12:');

/** "2 pm", or "2:30 pm" when the minutes matter. */
export const shortTime = (date) => time(date).replace(':00', '');

export function hourLabel(hour) {
  return `${hour % 12 || 12} ${hour % 24 < 12 ? 'am' : 'pm'}`;
}

export function zoneName() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'your local';
  return `${zone.split('/').pop().replaceAll('_', ' ')} time`;
}

export function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** The first of a month, some months away, so a 31st never skips a short month. */
export function addMonths(date, months) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + months, 1);
}

export const startOfMonth = (date) => addMonths(date, 0);

export function startOfWeek(date) {
  const monday = new Date(date);
  monday.setHours(0, 0, 0, 0);
  return addDays(monday, -((monday.getDay() + 6) % 7));
}

export function isSameDay(a, b) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

export function weekTitle(start) {
  const end = addDays(start, 6);
  const sameMonth = start.getMonth() === end.getMonth();
  return `${sameMonth ? start.getDate() : dayMonth(start)} to ${dayMonth(end)}`;
}

/** Local date as YYYY-MM-DD, used in the address bar. */
export function dateKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function countdown(until, now = Date.now()) {
  const left = Math.max(0, new Date(until) - now);
  if (left >= 2 * DAY) return `in ${Math.floor(left / DAY)} days`;
  const seconds = Math.ceil(left / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h) return `in ${h} h ${m} min`;
  return `in ${m}:${String(seconds % 60).padStart(2, '0')}`;
}
