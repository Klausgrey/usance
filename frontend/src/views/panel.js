import { CHANGED, CHECKING, reasonText } from '../lib/copy.js';
import { countdown, longDate, time, zoneName } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { showAmount } from '../lib/money.js';
import { lookOf, statusLine } from './block.js';
import { cross } from './icons.js';

export const closeButton = html`<button type="button" class="panel-close" data-action="close" data-key="close" aria-label="Close">${cross}</button>`;

export const money = (p) => `${showAmount(p.amount)} ${p.asset}`;

export function proof(payment, isSample) {
  const url = explorerUrl(payment.hash);
  if (url) return html`<p><a class="button" href="${url}" target="_blank" rel="noopener" data-key="proof">See the payment on Stellar Expert</a></p>
    <p class="quiet">Anyone can open this link. It opens in a new tab.</p>`;
  if (isSample) return html`<p class="quiet">This is sample data, so no money moved and there is no public link.</p>`;
  return html`<p class="quiet">The public link will be here in a moment.</p>`;
}

const cancelButton = (label, look = '') => html`<button type="button" class="button ${look}" data-action="cancel" data-key="cancel">${label}</button>`;

/** An approved payment has to be cancelled first, and a paid one stays as a record. */
const isRemovable = (p) => ['planned', 'missed', 'cancelled'].includes(p.status) || (p.status === 'not_paid' && new Date(p.expiresAt) < Date.now());

const removeLink = html`<p><button type="button" class="text-button" data-action="ask-remove" data-key="ask-remove">Remove from calendar</button></p>`;

const removeQuestion = html`<p><strong>Remove this payment?</strong> The event is deleted from your Google “Payments” calendar too.</p>
  <div class="next"><button type="button" class="button" data-action="remove-payment" data-key="remove-payment">Remove it</button>
    <button type="button" class="button button-plain" data-action="keep" data-key="keep">Keep it</button></div>`;

/** What approving allows, and nothing more. */
const promise = (p) => `The money can only go to this address, for this amount, from ${time(p.dueAt)} to ${time(p.expiresAt)}. It can only go once.`;

/** The explanation and buttons for each state. */
function state(payment, { isSample, walletStep }) {
  switch (payment.status) {
    case 'planned':
      return html`
        <p>${promise(payment)}</p>
        ${walletStep ? html`<div class="next">${walletStep}</div>` : html`<p><button type="button" class="button" data-action="approve" data-key="approve">Approve ${money(payment)}</button></p>
          <p class="quiet">Your wallet will ask you to sign. Usance never sees your key.</p>`}`;
    case 'approved':
      if (payment.changed) return html`
        <p><strong>${CHANGED}</strong></p>
        <p>The old payment is stopped on our side. Cancelling it with your wallet removes it from Stellar too.</p>
        <p>${cancelButton('Cancel the old payment')}</p>`;
      return html`
        <p class="countdown"><span data-countdown="${payment.dueAt}">${goesOut(payment.dueAt)}</span></p>
        <p>${cancelButton('Cancel this payment', 'button-plain')}</p>
        <p class="quiet">Deleting the calendar event only stops our server. To cancel for good, use this button and sign with your wallet. After that you can remove it from the calendar.</p>`;
    case 'sending':
      return payment.unsure
        ? html`<p>${CHECKING}</p>`
        : html`<p>The payment is on its way. This takes a few seconds.</p>`;
    case 'paid':
      return proof(payment, isSample);
    case 'cancelled':
      return html`<p>This payment won’t go out. No money left your account.</p>`;
    default:
      return html`<p>${reasonText(payment.reason)}</p>`;
  }
}

export function goesOut(dueAt) {
  return new Date(dueAt) > Date.now() ? `Goes out ${countdown(dueAt)}` : 'Going out any second now';
}

/** What is being paid: its state, the title as it was written, when, and the full address. `when` replaces a time that isn't set yet. */
export const details = (payment, when) => html`<p class="panel-status look-${lookOf(payment)}">${statusLine(payment)}</p>
  <h2 id="panel-title" tabindex="-1" data-key="panel-title">Pay ${payment.name} <span class="panel-amount">${money(payment)}</span></h2>
  <dl>
    ${payment.note && html`<div><dt>What it’s for</dt><dd>${payment.note}</dd></div>`}
    <div><dt>When</dt><dd>${when || html`${longDate(payment.dueAt)}, ${time(payment.dueAt)} <span class="quiet">${zoneName()}</span>`}</dd></div>
    <div><dt>${payment.name}’s address</dt><dd class="address">${payment.address}</dd></div>
  </dl>`;

/** The open payment. `walletStep` is what the wallet still needs before it can approve. `isLeaving` asks before removing it. */
export function panel(payment, options = {}) {
  return html`${closeButton}
    ${details(payment)}
    ${options.isLeaving ? removeQuestion : html`${state(payment, options)}${isRemovable(payment) && removeLink}`}
    <p class="problem" id="panel-problem" role="alert"></p>`;
}
