import { html } from '../lib/html.js';
import { faucetUrl } from '../lib/links.js';
import { showAmount, toUnits } from '../lib/money.js';
import { closeButton } from './panel.js';
import { personFields } from './person.js';

// The small panels behind the calendar's sidebar: people, wallet and weekly limit.

const title = (text) => html`${closeButton}<h2 id="panel-title" tabindex="-1" data-key="panel-title">${text}</h2>`;
const problem = html`<p class="problem" id="panel-problem" role="alert"></p>`;
const button = (action, label, look = '') => html`<p><button type="button" class="button ${look}" data-action="${action}" data-key="${action}">${label}</button></p>`;

/**
 * The next thing the wallet needs before it can pay, with the button that fixes it. Null when it is ready.
 * `needed` is the amount of the open payment.
 */
export function walletStep({ me, wallet, balance, needed }) {
  if (!me.wallet) return html`<p>You approve with your own Stellar wallet, such as Varial, set to testnet. Your key never leaves it.</p>
    ${button('connect', 'Connect a wallet')}`;
  if (wallet === 'empty') return html`<p>Your wallet is new, so it needs a little test XLM first. That pays Stellar’s fees, and it’s free.</p>
    ${button('fund', 'Get free test XLM')}`;
  if (wallet === 'no_usdc') return html`<p>Your wallet can’t hold USDC yet. Add it once, by signing in your wallet. This moves no money.</p>
    ${button('add-usdc', 'Add USDC to my wallet')}`;
  if (toUnits(balance) >= toUnits(needed ?? '0.0000001')) return null;
  return html`<p>${needed ? `You have ${showAmount(balance)} USDC and this needs ${showAmount(needed)}.` : 'Your wallet has no USDC yet.'} Test USDC is free from Circle. Copy your address, then choose Stellar on their page and paste it.</p>
    ${button('copy', 'Copy my address', 'button-plain')}
    <p><a class="button" href="${faucetUrl}" target="_blank" rel="noopener" data-key="faucet">Get free test USDC</a></p>
    <p class="quiet">This page notices when the money arrives.</p>`;
}

export const walletPanel = (state) => html`${title('Your wallet')}
  ${state.me.wallet && html`<dl><div><dt>Address</dt><dd class="address">${state.me.wallet}</dd></div></dl>`}
  ${walletStep(state) ?? html`<p>Ready. Payments come out of this wallet, and only after you approve them in it.</p>`}
  ${state.me.wallet && html`${button('connect', 'Use a different wallet', 'button-plain')}
    ${button('ask-disconnect', 'Disconnect', 'button-plain')}`}${problem}`;

export const peoplePanel = html`${title('People you pay')}
  <div class="people-saved"></div>
  <form id="person" novalidate>${personFields}<button class="button">Save this person</button>${problem}</form>`;

export const peopleSaved = (people) => people.length > 0 && html`<ul class="people">${people.map((p) => html`<li><strong>${p.name}</strong>
  <button type="button" class="text-button" data-action="ask-remove-person" data-id="${p.id}" data-key="remove-${p.id}" aria-label="Remove ${p.name}">Remove</button>
  <span class="address quiet">${p.address}</span></li>`)}</ul>`;

const payments = (count) => (count === 1 ? '1 payment' : `${count} payments`);

/** Only asked when approved payments are still to come, because disconnecting doesn't stop them. */
export const disconnectWallet = ({ walletApproved: count }) => html`${title('Disconnect your wallet?')}
  <p>${payments(count)} from this wallet ${count === 1 ? 'is' : 'are'} already approved and will still go out. To stop ${count === 1 ? 'it' : 'them'}, open ${count === 1 ? 'it' : 'each one'} in the calendar and cancel with this wallet. You can do that after disconnecting too.</p>
  <div class="next"><button type="button" class="button" data-action="disconnect" data-key="disconnect">Disconnect</button>
    <button type="button" class="button button-plain" data-action="keep" data-key="keep">Keep it connected</button></div>${problem}`;

/** Asks first, and says what happens to payments that haven't gone out. */
export const removePerson = ({ id, name, planned, approved }) => html`${title(`Remove ${name}?`)}
  ${planned > 0 && html`<p>${payments(planned)} to ${name} ${planned === 1 ? 'isn’t' : 'aren’t'} approved yet, and can’t be paid once ${name} is removed. To delete ${planned === 1 ? 'it' : 'them'} from your Google calendar too, open ${planned === 1 ? 'it' : 'each one'} and remove it first.</p>`}
  ${approved > 0 && html`<p>${payments(approved)} to ${name} ${approved === 1 ? 'is' : 'are'} already approved and will still go out. To stop ${approved === 1 ? 'it' : 'them'}, open ${approved === 1 ? 'it' : 'each one'} and cancel with your wallet.</p>`}
  <p>Past payments keep the name.</p>
  <div class="next"><button type="button" class="button" data-action="remove" data-id="${id}" data-key="remove">Remove ${name}</button>
    <button type="button" class="button button-plain" data-action="keep" data-key="keep">Keep ${name}</button></div>${problem}`;

export const limitPanel = ({ weeklyLimit }) => html`${title('Weekly limit')}
  <p>We won’t accept approvals that go over this in one week. It catches typing mistakes, like an extra zero.</p>
  <form id="limit" novalidate><div class="field"><label for="amount">Weekly limit</label>
      <div class="with-unit"><input id="amount" name="amount" inputmode="decimal" autocomplete="off" maxlength="17" value="${weeklyLimit ?? ''}" aria-describedby="amount-problem"><span>USDC</span></div>
      <p class="problem" id="amount-problem"></p></div>
    <button class="button">Save the limit</button>${problem}</form>`;
