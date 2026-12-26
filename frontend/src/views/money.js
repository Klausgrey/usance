import { html } from '../lib/html.js';
import { remaining, showAmount, toUnits } from '../lib/money.js';
import { shortAddress } from '../lib/copy.js';

// The top of the calendar's sidebar: what is in the wallet, what is free to spend, and what is left this week.

const open = (kind, label, { look = 'text-button', about, key = kind } = {}) => html`<button type="button" class="${look}" data-action="settings" data-kind="${kind}" data-key="${key}" ${about && html`aria-label="${about}"`}>${label}</button>`;

/** The one thing the wallet needs next, or null. The button opens the wallet panel, which explains it and does it. */
function need({ wallet, balance }, me) {
  if (!me.wallet) return ['Connect a Stellar wallet to see your balance and approve payments.', 'Connect a wallet'];
  if (wallet === 'empty') return ['Your wallet needs a little test XLM before it can hold USDC. It’s free.', 'Get test XLM'];
  if (wallet === 'no_usdc') return ['Your wallet can’t hold USDC yet. Add it once.', 'Add USDC'];
  if (toUnits(balance) === 0n) return ['There’s nothing to pay with yet. Test USDC is free.', 'Get test USDC'];
  return null;
}

/** Splits the balance into promised and free, or says how much is missing. */
function split({ balance, promised }) {
  if (toUnits(promised) === 0n) return null;
  const short = toUnits(promised) - toUnits(balance);
  return html`<dl><div><dt>In approved payments</dt><dd>${showAmount(promised)}</dd></div>
    ${short > 0n
      ? html`<div class="money-short"><dt>Still to add</dt><dd>${showAmount(remaining(promised, balance))}</dd></div>`
      : html`<div><dt>Free to spend</dt><dd>${showAmount(remaining(balance, promised))}</dd></div>`}</dl>`;
}

function week({ limit: { weekly, used } }) {
  if (!weekly) return html`<section class="money-week"><div class="money-top"><h2>This week</h2>${open('limit', 'Set a limit', { about: 'Set a weekly limit' })}</div></section>`;
  const left = remaining(weekly, used);
  const part = Number((toUnits(left) * 1000n) / toUnits(weekly)) / 10; // the bar shows what is left, like the words
  return html`<section class="money-week"><div class="money-top"><h2>This week</h2>${open('limit', 'Change limit', { about: 'Change weekly limit' })}</div>
    <p><strong>${showAmount(left)}</strong> of ${showAmount(weekly)} USDC left</p>
    <div class="bar" aria-hidden="true"><span style="width: ${part}%"></span></div></section>`;
}

export function moneyLeft(data, me) {
  const step = need(data, me);
  const amount = me.wallet && showAmount(data.balance);
  return html`<section class="money-now"><div class="money-top"><h2>Balance</h2>${me.wallet && open('wallet', shortAddress(me.wallet), { about: `Your wallet, ${shortAddress(me.wallet)}` })}</div>
    ${me.wallet && html`<p class="balance" style="--digits: ${amount.length}"><strong>${amount}</strong> USDC</p>${split(data)}`}
    ${step && html`<p class="money-need">${step[0]}</p>${open('wallet', step[1], { look: 'button', key: me.wallet ? 'wallet-need' : 'wallet' })}`}</section>${week(data)}`;
}
