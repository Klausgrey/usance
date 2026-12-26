import { CHANGED, shortReason, statusWord } from '../lib/copy.js';
import { time } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { showAmount } from '../lib/money.js';
import { stamp, tick } from './icons.js';

/** What the block says about its state. Colour and outline only repeat it. */
function statusLine(payment) {
  const word = statusWord[payment.status];
  switch (payment.status) {
    case 'planned':
      return html`<span>${word}</span> <mark>needs your OK</mark>`;
    case 'approved':
      return payment.changed
        ? html`<span>Changed</span> <mark>needs your OK</mark>`
        : html`${tick}<span>${word}</span>`;
    case 'sending':
      return html`<span>${payment.unsure ? 'Checking' : word}</span>`;
    case 'paid':
      return html`<span>Paid at ${time(payment.paidAt)}</span>`;
    case 'not_paid': {
      const reason = shortReason(payment.reason);
      return html`<span>${word}${reason && `, ${reason}`}</span>`;
    }
    default:
      return html`<span>${word}</span>`;
  }
}

const look = {
  planned: 'planned',
  approved: 'approved',
  sending: 'approved',
  paid: 'paid',
  not_paid: 'failed',
  missed: 'failed',
  cancelled: 'cancelled',
};

/** One payment on the calendar. `picture` makes it a picture instead of a button. */
export function block(payment, { selected = false, landed = false, picture = false } = {}) {
  const classes = `block block-${look[payment.status]}${landed ? ' block-landed' : ''}`;
  const body = html`
    ${payment.status === 'paid' && stamp}
    <span class="block-time">${time(payment.dueAt)}</span>
    <span class="block-name">${payment.name}</span>
    <span class="block-amount">${showAmount(payment.amount)} ${payment.asset}</span>
    <span class="block-status">${statusLine(payment)}</span>`;
  if (picture) return html`<div class="${classes}">${body}</div>`;
  return html`<button type="button" class="${classes}" data-action="open" data-id="${payment.id}" data-key="block-${payment.id}"
    aria-pressed="${selected ? 'true' : 'false'}" ${payment.changed && html`title="${CHANGED}"`}>
    ${body}</button>`;
}
