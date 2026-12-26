import { CHANGED, CHECKING, reasonText, statusWord } from '../lib/copy.js';
import { countdown, longDate, time, zoneName } from '../lib/dates.js';
import { html } from '../lib/html.js';
import { explorerUrl } from '../lib/links.js';
import { showAmount } from '../lib/money.js';
import { stamp, tick } from './icons.js';

const money = (p) => `${showAmount(p.amount)} ${p.asset}`;

function proof(payment, isSample) {
  const url = explorerUrl(payment.hash);
  if (url) return html`<p><a class="button" href="${url}" target="_blank" rel="noopener" data-key="proof">See the payment on Stellar Expert</a></p>
    <p class="quiet">Anyone can open this link. It opens in a new tab.</p>`;
  if (isSample) return html`<p class="quiet">This is sample data, so no money moved and there is no public link.</p>`;
  return html`<p class="quiet">The public link will be here in a moment.</p>`;
}

const cancelButton = (label = 'Cancel this payment') => html`<button type="button" class="button button-plain" data-action="cancel" data-key="cancel">${label}</button>`;

/** The heading, explanation and buttons for each state. */
function state(payment, { isDemo, isSample, noWallet }) {
  const window = `from ${time(payment.dueAt)} to ${time(payment.expiresAt)}`;
  switch (payment.status) {
    case 'planned':
      return html`
        <p class="panel-status"><mark>Needs your OK</mark></p>
        <p>The money can only go to this address, for this amount, ${window}. It can only go once.</p>
        ${noWallet
          ? html`<p><a class="button" href="/setup">Connect a wallet to approve</a></p>`
          : html`<p><button type="button" class="button" data-action="approve" data-key="approve">Approve ${money(payment)}</button></p>`}
        ${!isDemo && html`<p class="quiet">Your wallet will ask you to sign. Usance never sees your key.</p>`}`;
    case 'approved':
      if (payment.changed) return html`
        <p class="panel-status"><mark>${CHANGED}</mark></p>
        <p>The old payment is stopped on our side. Cancelling it with your wallet removes it from Stellar too.</p>
        <p>${cancelButton('Cancel the old payment')}</p>`;
      return html`
        <p class="panel-status">${tick} Approved</p>
        <p class="countdown"><span data-countdown="${payment.dueAt}">${goesOut(payment.dueAt)}</span></p>
        ${isDemo
          ? html`<p>There is no “pay now” button because the contract refuses to pay early.</p>`
          : html`<p>${cancelButton()}</p>
            <p class="quiet">Deleting the calendar event only stops our server. To cancel for good, use this button and sign with your wallet.</p>`}`;
    case 'sending':
      return payment.unsure
        ? html`<p class="panel-status">Checking</p><p>${CHECKING}</p>`
        : html`<p class="panel-status">Sending</p><p>The payment is on its way. This takes a few seconds.</p>`;
    case 'paid':
      return html`
        <div class="panel-paid">${stamp}<p class="panel-status">Paid at ${time(payment.paidAt)}</p></div>
        ${proof(payment, isSample)}`;
    case 'cancelled':
      return html`<p class="panel-status">Cancelled</p><p>This payment won’t go out. No money left your account.</p>`;
    default:
      return html`<p class="panel-status panel-failed">${statusWord[payment.status]}</p><p>${reasonText(payment.reason)}</p>`;
  }
}

export function goesOut(dueAt) {
  return new Date(dueAt) > Date.now() ? `Goes out ${countdown(dueAt)}` : 'Going out any second now';
}

/** Who, full address, how much, when, then what can be done about it. */
export function panel(payment, options = {}) {
  return html`
    ${!options.isDemo && html`<button type="button" class="text-button panel-close" data-action="close" data-key="close">Close</button>`}
    <h2 id="panel-title" tabindex="-1" data-key="panel-title">Pay ${payment.name} ${money(payment)}</h2>
    <dl>
      <div><dt>To</dt><dd>${payment.name}<span class="address">${payment.address}</span></dd></div>
      <div><dt>Amount</dt><dd>${money(payment)}</dd></div>
      <div><dt>When</dt><dd>${longDate(payment.dueAt)}, ${time(payment.dueAt)} <span class="quiet">(${zoneName()})</span></dd></div>
    </dl>
    ${state(payment, options)}
    <p class="problem" id="panel-problem" role="alert"></p>`;
}
