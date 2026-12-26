import { api } from '../api/index.js';
import { problemText } from '../lib/copy.js';
import { announce, onActions, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { calendarUrl, isAddress } from '../lib/links.js';
import { isAmount, showAmount } from '../lib/money.js';
import { tick } from './icons.js';

const STEPS = [['google', 'Your calendar'], ['wallet', 'Your wallet'], ['people', 'People you pay'], ['limit', 'Weekly limit']];

const isDone = {
  google: (me) => me?.google === 'ok',
  wallet: (me) => Boolean(me?.wallet),
  people: (me) => Boolean(me?.people.length),
  limit: (me) => Boolean(me?.weeklyLimit),
};

/** Errors from the server that belong to one field, so they show beside it. */
const FIELD_OF = { duplicate_name: 'name', bad_name: 'name', bad_address: 'address', payee_missing: 'address', bad_amount: 'amount' };

// Google asks for its button to be used exactly as supplied, so this is their file.
const googleButton = html`<button type="button" class="google" data-action="google" data-key="google">
  <img src="/google-sign-in.svg" width="198" height="44" alt="Sign in with Google"></button>`;

/** A finished step: one line that says what was saved, and a way to change it. */
const folded = (text, button) => html`<div class="step-line"><p class="step-saved">${tick}<span class="sr-only">Done.</span><span>${text}</span></p>${button}</div>`;

const change = (id, what) => html`<button type="button" class="text-button" data-action="unfold" data-id="${id}" data-key="unfold-${id}" aria-label="Change ${what}">Change</button>`;

function names(people) {
  const shown = people.slice(0, 3).map((p) => p.name);
  const more = people.length - shown.length;
  if (more) return `${shown.join(', ')} and ${more} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0];
}

const saved = {
  google: (me) => folded(me.email, html`<button type="button" class="text-button" data-action="sign-out" data-key="sign-out">Sign out</button>`),
  wallet: (me) => folded(html`<span class="address">${me.wallet}</span>`, html`<button type="button" class="text-button" data-action="wallet" data-key="wallet" aria-label="Change the wallet">Change</button>`),
  people: (me) => folded(names(me.people), change('people', 'the people you pay')),
  limit: (me) => folded(`${showAmount(me.weeklyLimit)} USDC a week`, change('limit', 'the weekly limit')),
};

/** Steps that could be done now, but aren't the next one. */
const skipped = {
  wallet: ['wallet', 'Connect it now'],
  people: ['unfold', 'Add people now'],
  limit: ['unfold', 'Set it now'],
};
const waiting = (id) => html`<button type="button" class="text-button" data-action="${skipped[id][0]}" data-id="${id}" data-key="unfold-${id}">${skipped[id][1]}</button>`;

const form = {
  google(me, config) {
    if (!config.google) return html`<p>Google sign in isn’t set up on this copy of Usance. You can still <a href="/">try it with test money</a>.</p>`;
    return html`<p>${me
      ? 'Google stopped sharing your calendar with Usance. Sign in again to reconnect it.'
      : 'We make a calendar called “Payments” and only read that one. Your other calendars stay private.'}</p>${googleButton}`;
  },
  wallet: () => html`<p>You approve payments with your own Stellar wallet, such as Varial. Your key never leaves it. Set the wallet to testnet.</p>
    <button type="button" class="button" data-action="wallet" data-key="wallet">Connect a wallet</button>`,
  // The list has its own slot, so removing someone never touches a half typed form.
  people: () => html`<p>Save each person’s name and address once. Your calendar then only needs the name.</p>
    <form id="person" novalidate>
      <div class="field"><label for="name">Name</label>
        <input id="name" name="name" autocomplete="off" maxlength="40" aria-describedby="name-problem event-title" placeholder=" ">
        <p class="problem" id="name-problem"></p>
        <div class="event"><p>What you’ll write in your calendar</p>
          <p class="event-title" id="event-title">Pay <span class="event-name"></span> 20 USDC</p></div></div>
      <div class="field"><label for="address">Stellar address</label>
        <input id="address" name="address" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="56" aria-describedby="address-help address-problem" placeholder=" ">
        <p class="quiet" id="address-help">Starts with G and has 56 characters. Ask them to send it to you.</p>
        <p class="problem" id="address-problem"></p></div>
      <button class="button">Save this person</button>
    </form>
    <div class="people-saved"></div>`,
  limit: (me) => html`<p>We won’t accept approvals that go over this in one week. It catches typing mistakes like 200 instead of 20.${!me.weeklyLimit && ' You can leave it for later.'}</p>
    <form id="limit" novalidate>
      <div class="field"><label for="amount">Weekly limit in USDC</label>
        <input id="amount" name="amount" inputmode="decimal" autocomplete="off" class="short" aria-describedby="amount-problem" placeholder=" ">
        <p class="problem" id="amount-problem"></p></div>
      <div class="form-end"><button class="button">${me.weeklyLimit ? 'Change the limit' : 'Save the limit'}</button>
        ${me.weeklyLimit && html`<button type="button" class="text-button" data-action="fold" data-id="limit">Keep ${showAmount(me.weeklyLimit)} USDC</button>`}</div>
    </form>`,
};

const peopleSaved = (people) => people.length > 0 && html`
  <h3>${people.length === 1 ? '1 person saved' : `${people.length} people saved`}</h3>
  <ul class="people">${people.map((p) => html`<li><strong>${p.name}</strong><span class="address">${p.address}</span>
    <button type="button" class="text-button" data-action="remove" data-id="${p.id}" data-key="remove-${p.id}" aria-label="Remove ${p.name}">Remove</button></li>`)}</ul>
  <button type="button" class="text-button" data-action="fold" data-id="people" data-key="fold-people">That’s everyone</button>`;

/** The end of setup. Blue and green pass over the yellow block once, the way a payment changes colour. */
const readyBlock = (title) => html`<div class="ready-block">
  <p><strong>${title}</strong><span>Write this</span></p>
  <p class="ready-approved" aria-hidden="true"><strong>${title}</strong><span>Approved</span></p>
  <p class="ready-paid" aria-hidden="true"><strong>${title}</strong><span>Paid</span></p></div>`;

const ready = (name) => html`${readyBlock(`Pay ${name} 20 USDC`)}
  <div><h2>You’re ready</h2>
    <p>Add “Pay ${name} 20 USDC” to your Payments calendar, at the time you want it paid. It shows up in your week, and you approve it there.</p>
    <p class="form-end"><a class="button" href="/week" data-key="to-week">Go to your week</a>
      <a class="button button-plain" href="${calendarUrl}" target="_blank" rel="noopener" data-key="to-google">Open Google Calendar</a></p></div>`;

/** Everything needed before the first payment, on one page. */
export function setup(root, { config, me: signedIn, signal, updateMe, query }) {
  let me = signedIn;
  let wasReady = null;
  const open = new Set(); // steps with their form showing. They stay open until saved or closed, so typing is never lost

  paint(root, html`<div class="page-setup"><div class="page-top"><h1>Setup</h1><p>Do this once. After that, you only need your calendar.</p></div>
    <div class="setup-steps">
      ${STEPS.map(([id, title]) => html`<section class="step" data-of="${id}" aria-labelledby="${id}-title"><h2 id="${id}-title">${title}</h2>
          <div><div class="step-body" data-step="${id}"></div><p class="problem" data-problem="${id}" role="alert"></p></div></section>`)}
    </div>
    <section class="setup-end" aria-label="Ready"></section></div>`);

  const step = (id) => root.querySelector(`[data-step="${id}"]`);
  const problemOf = (id) => root.querySelector(`[data-problem="${id}"]`);
  const end = root.querySelector('.setup-end');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  const showName = () => {
    const slot = root.querySelector('.event-name');
    if (!slot) return;
    const typed = root.querySelector('#name').value.trim();
    slot.textContent = typed || 'their name';
    slot.classList.toggle('event-blank', !typed);
  };

  // The colours wait until the end is on screen, because the person may still be typing further up.
  const seen = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    seen.disconnect();
    end.classList.add('setup-celebrate');
  }, { threshold: 0.6 });
  signal.addEventListener('abort', () => seen.disconnect());

  const draw = () => {
    const next = STEPS.map(([id]) => id).find((id) => !isDone[id](me));
    if (!me) open.clear();
    if (next) open.add(next);
    for (const [id] of STEPS) {
      const section = step(id).closest('.step');
      const state = open.has(id) ? 'open' : isDone[id](me) ? 'done' : 'waiting';
      const before = section.dataset.state;
      section.dataset.state = state;
      if (state === 'open') paint(step(id), form[id](me, config));
      else if (state === 'done') paint(step(id), saved[id](me));
      else paint(step(id), me ? waiting(id) : html`<p class="quiet">Needs Google first.</p>`);
      if (before && before !== state && !calm.matches) {
        step(id).animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      }
    }
    if (open.has('people')) {
      paint(root.querySelector('.people-saved'), peopleSaved(me.people));
      showName();
    }

    const isReady = isDone.google(me) && isDone.wallet(me) && isDone.people(me);
    paint(end, isReady && ready(me.people[0].name));
    end.hidden = !isReady;
    if (isReady && wasReady === false) {
      announce('You’re ready to write your first payment.');
      if (!calm.matches) seen.observe(end);
    }
    if (!isReady) {
      seen.disconnect();
      end.classList.remove('setup-celebrate');
    }
    wasReady = isReady;
  };

  /** Runs one save, keeps what was typed if it fails, and puts the problem beside it. */
  const save = async (button, label, id, work) => {
    problemOf(id).textContent = '';
    try {
      const next = await whileBusy(button, label, work);
      if (signal.aborted) return false;
      me = next;
      updateMe(me);
      // People stay open, because most people have more than one to add.
      if (id !== 'people') open.delete(id);
      draw();
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      const input = button.closest('form')?.elements[FIELD_OF[error.code]];
      if (input) {
        check(input, problemText(error));
        input.focus();
      } else problemOf(id).textContent = problemText(error);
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
      if (!value) return 'Paste their Stellar address.';
      if (value.length !== 56) return `This has ${value.length} ${value.length === 1 ? 'character' : 'characters'}. A full Stellar address has 56 and starts with G.`;
      return 'This isn’t a Stellar address. It should start with G, then only capital letters and the numbers 2 to 7.';
    },
    amount: (value) => (isAmount(value) ? '' : 'Write an amount above zero, like 200.'),
  };
  const isValid = (input) => check(input, checks[input.name](input.value.trim()));

  draw();
  if (query.has('problem')) { // Google sign in sends people back here, with a code if it went wrong
    problemOf('google').textContent = problemText({ code: query.get('problem') });
    window.history.replaceState(null, '', '/setup');
  }
  onActions(root, signal, {
    google: () => api.signIn(),
    'sign-out': async (button) => {
      if (await save(button, 'Signing out…', 'google', () => api.signOut().then(() => null))) root.querySelector('.google')?.focus();
    },
    wallet: (button) => save(button, 'Check your wallet…', 'wallet', () => api.connectWallet()),
    unfold: (button) => {
      const { id } = button.dataset;
      open.add(id);
      draw();
      step(id).querySelector('input').focus();
    },
    fold: (button) => {
      const { id } = button.dataset;
      problemOf(id).textContent = '';
      if (id === 'people' && [...root.querySelectorAll('#person input')].some((input) => input.value.trim())) {
        problemOf(id).textContent = 'You haven’t saved the person you’re typing. Save them, or clear the boxes.';
        return;
      }
      open.delete(id);
      draw();
      step(id).querySelector('button').focus();
    },
    remove: async (button) => {
      if (await save(button, 'Removing…', 'people', () => api.removePerson(button.dataset.id))) root.querySelector('#name').focus();
    },
  });
  root.addEventListener('input', ({ target }) => {
    if (target.id === 'name') showName();
    if (target.getAttribute('aria-invalid') === 'true') isValid(target);
  }, { signal });
  root.addEventListener('focusout', ({ target }) => {
    if (target.matches('.field input') && target.value.trim()) isValid(target);
  }, { signal });
  root.addEventListener('submit', async (event) => {
    event.preventDefault();
    const sent = event.target;
    const inputs = [...sent.querySelectorAll('input')];
    const wrong = inputs.filter((input) => !isValid(input));
    if (wrong.length) return wrong[0].focus();
    const button = sent.querySelector('.button');
    if (button.getAttribute('aria-disabled') === 'true') return;
    const values = Object.fromEntries(inputs.map((input) => [input.name, input.value.trim()]));
    if (sent.id === 'person') {
      if (!await save(button, 'Saving…', 'people', () => api.addPerson(values))) return;
      sent.reset();
      showName();
      announce(`${values.name} is saved.`);
      root.querySelector('#name').focus();
    } else if (await save(button, 'Saving…', 'limit', () => api.saveLimit(values.amount))) {
      step('limit').querySelector('button').focus();
    }
  }, { signal });
}
