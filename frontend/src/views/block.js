import { CHANGED, shortReason, statusWord } from '../lib/copy.js';
import { time } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { showAmount } from '../lib/money.js';
import { attention, cross, onItsWay, tick, waiting } from './icons.js';

/** The icon alone, for where there is no room for words. */
export function statusIcon(payment) {
  if (payment.changed) return attention;
  return { planned: waiting, approved: tick, sending: onItsWay, paid: tick, not_paid: cross, missed: cross, cancelled: cross }[payment.status];
}

/** The state in words, with an icon. Colour only repeats it. `more` is left out where there is no room. */
export function statusLine(payment) {
  const word = statusWord[payment.status];
  const more = (text) => html`<span class="more">${text}</span>`;
  switch (payment.status) {
    case 'planned':
      // A demo visitor can't approve our examples.
      if (payment.example) return html`${waiting}<span class="words">${word}, not approved</span>`;
      return html`${waiting}<span class="words">${more(`${word}, `)}<strong>needs your OK</strong></span>`;
    case 'approved':
      return payment.changed
        ? html`${attention}<span class="words">${more('Changed, ')}<strong>needs your OK</strong></span>`
        : html`${tick}<span class="words">${word}</span>`;
    case 'sending':
      return html`${onItsWay}<span class="words">${payment.unsure ? 'Checking' : word}</span>`;
    case 'paid':
      return html`${tick}<span class="words">Paid${more(` at ${time(payment.paidAt)}`)}</span>`;
    case 'not_paid':
    case 'missed': {
      const reason = payment.status === 'not_paid' && shortReason(payment.reason);
      return html`${cross}<span class="words">${word}${reason && more(`, ${reason}`)}</span>`;
    }
    default:
      return html`<span class="words">${word}</span>`;
  }
}

const looks = {
  planned: 'planned',
  approved: 'approved',
  sending: 'approved',
  paid: 'paid',
  not_paid: 'failed',
  missed: 'failed',
  cancelled: 'cancelled',
};

/** The colour of a payment. A changed one is yellow again, because it needs a new OK. */
export const lookOf = (payment) => (payment.changed ? 'planned' : looks[payment.status]);

/** "Pay Bola 20 USDC", the way it was written. A long name is cut short, the amount never is. */
const title = ({ name, amount, asset }) => html`<span class="block-title"><span class="block-name">Pay ${name}</span> <span class="block-amount">${showAmount(amount)} ${asset}</span></span>`;

// The status each payment last had on screen, so that a change moves once and a redraw doesn't repeat it.
const lastDrawn = new Map();

function justChanged({ id, status }) {
  const last = lastDrawn.get(id);
  if (last?.status !== status) lastDrawn.set(id, { status, at: last ? Date.now() : 0 });
  return Date.now() - lastDrawn.get(id).at < 1000;
}

/** One payment on the calendar. */
export function block(payment, { selected = false, landed = false } = {}) {
  const changed = justChanged(payment);
  const motion = (changed && landed && ' block-landed') || (changed && payment.status === 'approved' && ' block-filling');
  return html`<button type="button" class="block look-${lookOf(payment)}${motion}" data-action="open" data-id="${payment.id}" data-key="block-${payment.id}"
    aria-pressed="${selected ? 'true' : 'false'}" ${payment.changed && html`title="${CHANGED}"`}>
    ${title(payment)}
    ${payment.note && html`<span class="block-note">${payment.note}</span>`}
    <span class="block-time">${time(payment.dueAt)}</span>
    <span class="block-status">${statusLine(payment)}</span></button>`;
}
