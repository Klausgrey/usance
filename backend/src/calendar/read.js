// Decides what a calendar event says. Nothing is guessed: it either reads exactly like
// "Pay Bola 20 USDC" and passes every check, or it is rejected with a reason.
import { toUnits } from '../money.js';
import { fromDescription } from '../note.js';

const TITLE = /^pay (.{1,40}) (\d{1,9}(?:\.\d{1,7})?) usdc$/i;
const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();

/** Answers { name, amount, dueAt, note }, or { reason } with a code the page explains. */
export function readEvent(event, user) {
  if (!same(event.organizer?.email, user.calendar_id) || !same(event.creator?.email, user.email)) return { reason: { code: 'not_yours' } };
  if (event.attendees?.length) return { reason: { code: 'guests' } };
  if (event.recurrence || event.recurringEventId) return { reason: { code: 'repeats' } };
  if (!event.start?.dateTime) return { reason: { code: 'all_day' } };
  const [, name, amount] = (event.summary ?? '').trim().replace(/\s+/g, ' ').match(TITLE) ?? [];
  const units = name ? toUnits(amount) : 0n;
  if (units <= 0n) return { reason: { code: 'title' } };
  return { name, amount: units, dueAt: new Date(event.start.dateTime), note: fromDescription(event.description) };
}

/** True if the event still says what the payment was made from. The note doesn't count, because it changes nothing about the money. */
export const isSame = (said, payment) => !said.reason
  && same(said.name, payment.payee_name)
  && said.amount === BigInt(payment.amount)
  && said.dueAt.getTime() === payment.due_at.getTime();

/** What the page shows for an event that can't be paid. */
export const toRejected = (event, reason) => ({
  id: event.id,
  title: event.summary || '(No title)',
  startsAt: event.start?.dateTime ? new Date(event.start.dateTime).toISOString() : `${event.start?.date}T12:00:00.000Z`,
  reason,
});
