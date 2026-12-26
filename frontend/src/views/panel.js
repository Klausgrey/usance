import { CHANGED, CHECKING, reasonText } from '../lib/copy.js';
import { countdown, longDate, time, zoneName } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { showAmount } from '../lib/money.js';
import { lookOf, statusLine } from './block.js';
import { cross, stamp } from './icons.js';

const money = (p) => `${showAmount(p.amount)} ${p.asset}`;

function proof(payment, isSample) {
  const url = explorerUrl(payment.hash);
  if (url) return html`<p><a class="button" href="${url}" target="_blank" rel="noopener" data-key="proof">See the payment on Stellar Expert</a></p>
    <p class="quiet">Anyone can open this link. It opens in a new tab.</p>`;
  if (isSample) return html`<p class="quiet">This is sample data, so no money moved and there is no public link.</p>`;
  return html`<p class="quiet">The public link will be here in a moment.</p>`;
}

const cancelButton = (label, look = '') => html`<button type="button" class="button ${look}" data-action="cancel" data-key="cancel">${label}</button>`;

/** The explanation and buttons for each state. */
function state(payment, { isDemo, isSample, noWallet }) {
  const window = `from ${time(payment.dueAt)} to ${time(payment.expiresAt)}`;
  switch (payment.status) {
    case 'planned':
      return html`
        <p>The money can only go to this address, for this amount, ${window}. It can only go once.</p>
        ${noWallet
          ? html`<p><a class="button" href="/setup">Connect a wallet to approve</a></p>`
          : html`<p><button type="button" class="button" data-action="approve" data-key="approve">Approve ${money(payment)}</button></p>`}
        ${!isDemo && !noWallet && html`<p class="quiet">Your wallet will ask you to sign. Usance never sees your key.</p>`}`;
    case 'approved':
      if (payment.changed) return html`
        <p><strong>${CHANGED}</strong></p>
        <p>The old payment is stopped on our side. Cancelling it with your wallet removes it from Stellar too.</p>
        <p>${cancelButton('Cancel the old payment')}</p>`;
      if (isDemo) return html`<p>That’s all you need to do. The payment goes out by itself.</p>`;
      return html`
        <p class="countdown"><span data-countdown="${payment.dueAt}">${goesOut(payment.dueAt)}</span></p>
        <p>${cancelButton('Cancel this payment', 'button-plain')}</p>
        <p class="quiet">Deleting the calendar event only stops our server. To cancel for good, use this button and sign with your wallet.</p>`;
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

/** The top is the block it came from, in the same colour. Then who, full address, how much, when, then what can be done about it. */
export function panel(payment, options = {}) {
  return html`
    <div class="panel-top look-${lookOf(payment)}">
      ${!options.isDemo && html`<button type="button" class="panel-close" data-action="close" data-key="close" aria-label="Close">${cross}</button>`}
      <h2 id="panel-title" tabindex="-1" data-key="panel-title">Pay ${payment.name} <span class="panel-amount">${money(payment)}</span></h2>
      <p class="panel-status">${statusLine(payment)}</p>
      ${payment.status === 'paid' && stamp}
    </div>
    <dl>
      <div><dt>To</dt><dd>${payment.name}<span class="address">${payment.address}</span></dd></div>
      <div><dt>Amount</dt><dd>${money(payment)}</dd></div>
      <div><dt>When</dt><dd>${longDate(payment.dueAt)}, ${time(payment.dueAt)} <span class="quiet">(${zoneName()})</span></dd></div>
    </dl>
    ${state(payment, options)}
    <p class="problem" id="panel-problem" role="alert"></p>`;
}
