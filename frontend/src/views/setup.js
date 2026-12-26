import { api } from '../api/index.js';
import { problemText } from '../lib/copy.js';
import { onActions, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { isAddress } from '../lib/links.js';
import { isAmount, showAmount } from '../lib/money.js';
import { tick } from './icons.js';

const done = (text) => html`<p class="done">${tick} ${text}</p>`;

// Google asks for its button to be used exactly as supplied, so this is their file.
const googleButton = html`<button type="button" class="google" data-action="google" data-key="google">
  <img src="/google-sign-in.svg" width="198" height="44" alt="Sign in with Google"></button>`;

function google(me, config) {
  if (me?.google === 'ok') return html`${done(`Connected as ${me.email}`)}
    <p>We made a calendar called “Payments”. It’s the only one we read.</p>
    <button type="button" class="text-button" data-action="sign-out" data-key="sign-out">Sign out</button>`;
  if (!config.google) return html`<p>Google sign in isn’t set up on this copy of Usance. You can still <a href="/">try it with test money</a>.</p>`;
  return html`<p>We make a calendar called “Payments” and only read that one. Your other calendars stay private.</p>${googleButton}`;
}

function wallet(me) {
  if (me?.wallet) return html`${done('Connected')}<p class="address">${me.wallet}</p>
    <button type="button" class="text-button" data-action="wallet" data-key="wallet">Use a different wallet</button>`;
  return html`<p>You approve payments with your own Stellar wallet, such as Varial. Your key never leaves it. Set the wallet to testnet.</p>
    ${me ? html`<button type="button" class="button" data-action="wallet" data-key="wallet">Connect a wallet</button>` : later}`;
}

const later = html`<p class="quiet">Connect Google first.</p>`;

function people(me) {
  if (!me) return html`<p>Save each person’s name and address once. Your calendar then only needs the name.</p>${later}`;
  return html`
    ${me.people.length
      ? html`<ul class="people">${me.people.map((p) => html`<li><div><strong>${p.name}</strong><span class="address">${p.address}</span></div>
        <button type="button" class="text-button" data-action="remove" data-id="${p.id}" data-key="remove-${p.id}" aria-label="Remove ${p.name}">Remove</button></li>`)}</ul>`
      : html`<p>Save each person’s name and address once. Your calendar then only needs the name.</p>`}
    <form id="person" novalidate>
      <div class="field"><label for="name">Name</label>
        <input id="name" name="name" autocomplete="off" maxlength="40" aria-describedby="name-problem">
        <p class="problem" id="name-problem"></p></div>
      <div class="field"><label for="address">Stellar address</label>
        <input id="address" name="address" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="56" aria-describedby="address-help address-problem">
        <p class="quiet" id="address-help">Starts with G and has 56 characters. Ask them to send it to you.</p>
        <p class="problem" id="address-problem"></p></div>
      <button class="button">Save this person</button>
    </form>`;
}

function limit(me) {
  const text = html`<p>We won’t accept approvals that go over this in one week. It catches typing mistakes like 200 instead of 20.</p>`;
  if (!me) return html`${text}${later}`;
  return html`${me.weeklyLimit ? done(`${showAmount(me.weeklyLimit)} USDC a week`) : text}
    <form id="limit" novalidate>
      <div class="field"><label for="amount">Weekly limit in USDC</label>
        <input id="amount" name="amount" inputmode="decimal" autocomplete="off" class="short" aria-describedby="amount-problem">
        <p class="problem" id="amount-problem"></p></div>
      <button class="button">${me.weeklyLimit ? 'Change the limit' : 'Save the limit'}</button>
    </form>`;
}

/** Everything needed before the first payment, on one page. */
export function setup(root, { config, me: signedIn, signal, updateMe }) {
  let me = signedIn;

  paint(root, html`<div class="page-setup"><div class="page-top"><h1>Setup</h1><p>Do this once. After that, you only need your calendar.</p></div>
    <div class="steps">
      ${[['google', 'Your calendar'], ['wallet', 'Your wallet'], ['people', 'People you pay'], ['limit', 'Weekly limit']]
        .map(([id, title]) => html`<section aria-labelledby="${id}-title"><h2 id="${id}-title">${title}</h2>
          <div><div data-step="${id}"></div><p class="problem" data-problem="${id}" role="alert"></p></div></section>`)}
    </div>
    <div class="setup-end"></div></div>`);

  const step = (id) => root.querySelector(`[data-step="${id}"]`);
  const draw = () => {
    paint(step('google'), google(me, config));
    paint(step('wallet'), wallet(me));
    paint(step('people'), people(me));
    paint(step('limit'), limit(me));
    const ready = me?.google === 'ok' && me.wallet && me.people.length > 0;
    paint(root.querySelector('.setup-end'), ready && html`<p>You’re ready. Add “Pay ${me.people[0].name} 20 USDC” to your Payments calendar.</p>
      <p><a class="button" href="/week">Go to your week</a></p>`);
  };

  /** Runs one save, keeps what was typed if it fails, and puts the problem beside it. */
  const save = async (button, label, problem, work) => {
    problem.textContent = '';
    try {
      const next = await whileBusy(button, label, work);
      if (signal.aborted) return false;
      me = next;
      updateMe(me);
      draw();
      return true;
    } catch (error) {
      problem.textContent = problemText(error);
      return false;
    }
  };

  const check = (input, message) => {
    root.querySelector(`#${input.id}-problem`).textContent = message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    return !message;
  };
  const checks = {
    name: (value) => (value ? '' : 'Write the name you’ll use in your calendar.'),
    address: (value) => {
      if (isAddress(value)) return '';
      return value ? 'This isn’t a full Stellar address. It should start with G and have 56 characters.' : 'Paste their Stellar address.';
    },
    amount: (value) => (isAmount(value) ? '' : 'Write an amount above zero, like 200.'),
  };
  const isValid = (input) => check(input, checks[input.name](input.value.trim()));

  draw();
  onActions(root, signal, {
    google: () => api.signIn(),
    'sign-out': async (button) => {
      await save(button, 'Signing out…', root.querySelector('[data-problem="google"]'), () => api.signOut().then(() => null));
    },
    wallet: (button) => save(button, 'Check your wallet…', root.querySelector('[data-problem="wallet"]'), () => api.connectWallet()),
    remove: async (button) => {
      const removed = await save(button, 'Removing…', root.querySelector('[data-problem="people"]'), () => api.removePerson(button.dataset.id));
      if (removed) root.querySelector('#name').focus();
    },
  });
  root.addEventListener('focusout', ({ target }) => {
    if (target.matches('.field input') && target.value.trim()) isValid(target);
  }, { signal });
  root.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const inputs = [...form.querySelectorAll('input')];
    const wrong = inputs.filter((input) => !isValid(input));
    if (wrong.length) return wrong[0].focus();
    const button = form.querySelector('.button');
    if (button.getAttribute('aria-disabled') === 'true') return;
    const values = Object.fromEntries(inputs.map((input) => [input.name, input.value.trim()]));
    if (form.id === 'person') {
      if (await save(button, 'Saving…', root.querySelector('[data-problem="people"]'), () => api.addPerson(values))) root.querySelector('#name').focus();
    } else {
      await save(button, 'Saving…', root.querySelector('[data-problem="limit"]'), () => api.saveLimit(values.amount));
    }
  }, { signal });
}
