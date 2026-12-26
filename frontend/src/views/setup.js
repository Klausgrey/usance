import { api } from '../api/index.js';
import { problemText } from '../lib/copy.js';
import { addDays, dayNumber, hourLabel, shortWeekday } from '../lib/dates.js';
import { announce, onActions, whileBusy } from '../lib/dom.js';
import { html, paint } from '../lib/html.js';
import { calendarUrl, isAddress } from '../lib/links.js';
import { isAmount, showAmount } from '../lib/money.js';
import { down, tick } from './icons.js';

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

function names(people) {
  const shown = people.slice(0, 3).map((p) => p.name);
  const more = people.length - shown.length;
  if (more) return `${shown.join(', ')} and ${more} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0];
}

/** What a finished step saved, in a few words beside its title. */
const saved = {
  google: (me) => me.email,
  wallet: (me) => `${me.wallet.slice(0, 4)}…${me.wallet.slice(-4)}`,
  people: (me) => names(me.people),
  limit: (me) => `${showAmount(me.weeklyLimit)} USDC`,
};

/** The title of a step. Pressing it opens the step and closes the others, so there is one thing to do at a time. */
const head = (id, title, me) => html`<span class="step-mark">${isDone[id](me) && html`${tick}<span class="sr-only">Done.</span>`}</span>
  <span class="step-title">${title}</span>
  <span class="step-saved">${isDone[id](me) ? saved[id](me) : id === 'limit' ? 'Optional' : ''}</span>${down}`;

/** An afternoon in the calendar with one payment in it, so a title looks like an event and not like a button. */
function afternoon(blocks) {
  const friday = addDays(new Date(), (5 - new Date().getDay() + 7) % 7);
  return html`<div class="slice"><p class="slice-day"><span>${shortWeekday(friday)}</span> <strong>${dayNumber(friday)}</strong></p>
    <div class="slice-hours">${[13, 14, 15, 16].map((hour) => html`<span aria-hidden="true">${hourLabel(hour)}</span>`)}<div class="slice-slot">${blocks}</div></div></div>`;
}

const form = {
  google(me, config) {
    if (me?.google === 'ok') return html`<p>Signed in as <strong>${me.email}</strong>. We only read the calendar called “Payments”.</p>
      <button type="button" class="button button-plain" data-action="sign-out" data-key="sign-out">Sign out</button>`;
    if (!config.google) return html`<p>Google sign in isn’t set up on this copy of Usance. You can still <a href="/">try it with test money</a>.</p>`;
    return html`<p>${me
      ? 'Google stopped sharing your calendar with Usance. Sign in again to reconnect it.'
      : 'We make a calendar called “Payments” and only read that one. Your other calendars stay private.'}</p>${googleButton}`;
  },
  wallet: (me) => (me?.wallet
    ? html`<p>Payments come out of this wallet, and only after you approve them in it.</p><p class="address">${me.wallet}</p>
      <button type="button" class="button button-plain" data-action="wallet" data-key="wallet">Use a different wallet</button>`
    : html`<p>You approve payments with your own Stellar wallet, such as Varial. Your key never leaves it. Set the wallet to testnet.</p>
      <button type="button" class="button" data-action="wallet" data-key="wallet">Connect a wallet</button>`),
  // The list has its own slot, so removing someone never touches a half typed form.
  people: () => html`<p>Save each person’s name and address once. Your calendar then only needs the name.</p>
    <form id="person" novalidate>
      <div class="field"><label for="name">Name</label>
        <input id="name" name="name" autocomplete="off" maxlength="40" aria-describedby="name-problem event-title" placeholder=" ">
        <p class="problem" id="name-problem"></p></div>
      <div class="field"><label for="address">Stellar address</label>
        <input id="address" name="address" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="56" aria-describedby="address-help address-problem" placeholder=" ">
        <p class="quiet" id="address-help">Starts with G and has 56 characters. Ask them to send it to you.</p>
        <p class="problem" id="address-problem"></p></div>
      <button class="button">Save this person</button>
      <div class="preview"><p class="quiet">An example in your calendar</p>
        ${afternoon(html`<p class="slice-event"><strong id="event-title">Pay <span class="event-name"></span> 20 USDC</strong><span>${hourLabel(14)}</span></p>`)}
        <p class="slice-note">20 is only an example. You choose the amount, day and time for every payment.</p></div>
    </form>
    <div class="people-saved"></div>`,
  limit: (me) => html`<p>We won’t accept approvals that go over this in one week. It catches typing mistakes like 200 instead of 20.</p>
    <form id="limit" novalidate>
      <div class="field"><label for="amount">Weekly limit in USDC</label>
        <input id="amount" name="amount" inputmode="decimal" autocomplete="off" class="short" aria-describedby="amount-problem" placeholder=" ">
        <p class="problem" id="amount-problem"></p></div>
      <div class="form-end"><button class="button">${me?.weeklyLimit ? 'Change the limit' : 'Save the limit'}</button>
</div>
    </form>`,
};

const peopleSaved = (people) => people.length > 0 && html`
  <h3>${people.length === 1 ? '1 person saved' : `${people.length} people saved`}</h3>
  <ul class="people">${people.map((p) => html`<li><strong>${p.name}</strong><span class="address">${p.address}</span>
    <a href="/calendar?pay=${p.id}" data-key="pay-${p.id}" aria-label="New payment to ${p.name}">New payment</a>
    <button type="button" class="text-button" data-action="remove" data-id="${p.id}" data-key="remove-${p.id}" aria-label="Remove ${p.name}">Remove</button></li>`)}</ul>`;

/** The end of setup. Blue and green pass over the yellow event once, the way a payment changes colour. */
const readyEvent = (title) => afternoon(html`<p class="slice-event"><strong>${title}</strong><span>${hourLabel(14)}</span></p>
  <p class="slice-event slice-approved" aria-hidden="true"><strong>${title}</strong><span>Approved</span></p>
  <p class="slice-event slice-paid" aria-hidden="true"><strong>${title}</strong><span>Paid</span></p>`);

const ready = ({ id, name }) => html`<div><h2>You’re ready</h2>
    <p>Make a new payment and choose how much to send and when. You can also write it in Google Calendar, like “Pay ${name} 20 USDC”, with any amount.</p>
    <p class="form-end"><a class="button" href="/calendar?pay=${id}" data-key="to-calendar">New payment</a>
      <a class="button button-plain" href="${calendarUrl}" target="_blank" rel="noopener" data-key="to-google">Open Google Calendar</a></p></div>
  ${readyEvent(`Pay ${name} 20 USDC`)}`;

/** Everything needed before the first payment, on one page. */
export function setup(root, { config, me: signedIn, signal, updateMe, query }) {
  let me = signedIn;
  let wasReady = null;
  let openId; // the one step that is open. The others keep what was typed in them, out of sight

  paint(root, html`<div class="page-setup"><div class="page-top"><h1>Setup</h1><p>Do this once. After that, you only need your calendar.</p></div>
    <div class="setup-steps">
      ${STEPS.map(([id]) => html`<section class="step" data-of="${id}">
        <h2><button type="button" class="step-head" id="head-${id}" data-action="toggle" data-id="${id}" aria-controls="panel-${id}"></button></h2>
        <div class="step-panel" id="panel-${id}" role="region" aria-labelledby="head-${id}" hidden><div class="step-body" data-step="${id}"></div><p class="problem" data-problem="${id}" role="alert"></p></div></section>`)}
    </div>
    <section class="setup-end" aria-label="Ready"></section></div>`);

  const step = (id) => root.querySelector(`[data-step="${id}"]`);
  const headOf = (id) => root.querySelector(`#head-${id}`);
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
    for (const [id, title] of STEPS) {
      const button = headOf(id);
      const body = button.closest('.step').querySelector('.step-panel');
      const isOpen = id === openId;
      const isLocked = !me && id !== 'google';
      button.closest('.step').dataset.state = isOpen ? 'open' : isDone[id](me) ? 'done' : 'waiting';
      paint(button, head(id, title, me));
      button.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      button.setAttribute('aria-disabled', isLocked ? 'true' : 'false');
      paint(step(id), isLocked ? '' : form[id](me, config));
      const opens = isOpen && body.hidden;
      body.hidden = !isOpen;
      if (opens && wasReady !== null && !calm.matches) {
        body.animate([{ height: 0, opacity: 0 }, { height: `${body.offsetHeight}px`, opacity: 1 }], { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      }
    }
    if (me) {
      paint(root.querySelector('.people-saved'), peopleSaved(me.people));
      showName();
    }

    const isReady = isDone.google(me) && isDone.wallet(me) && isDone.people(me);
    paint(end, isReady && ready(me.people[0]));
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

  const nextStep = () => STEPS.slice(0, 3).map(([id]) => id).find((id) => !isDone[id](me)) ?? null;
  const showProblem = (id, error) => {
    problemOf(id).textContent = error ? problemText(error) : '';
    problemOf(id).classList.toggle('quiet', error?.code === 'connect_closed'); // closing the wallet is a choice, not a fault
  };

  /** Runs one save, keeps what was typed if it fails, and puts the problem beside it. */
  const save = async (button, label, id, work) => {
    showProblem(id);
    try {
      const next = await whileBusy(button, label, work);
      if (signal.aborted) return false;
      me = next;
      updateMe(me);
      // People stay open, because most people have more than one to add.
      if (id !== 'people') openId = nextStep();
      draw();
      if (id !== 'people') headOf(openId ?? id).focus();
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      const input = button.closest('form')?.elements[FIELD_OF[error.code]];
      if (input) {
        check(input, problemText(error));
        input.focus();
      } else showProblem(id, error);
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

  openId = nextStep();
  draw();
  if (query.has('problem')) { // Google sign in sends people back here, with a code if it went wrong
    openId = 'google';
    draw();
    showProblem('google', { code: query.get('problem') });
    window.history.replaceState(null, '', '/setup');
  }
  onActions(root, signal, {
    google: () => api.signIn(),
    'sign-out': (button) => save(button, 'Signing out…', 'google', () => api.signOut().then(() => null)),
    wallet: (button) => save(button, 'Check your wallet…', 'wallet', () => api.connectWallet()),
    toggle: (button) => {
      openId = openId === button.dataset.id ? null : button.dataset.id;
      draw();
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
    } else await save(button, 'Saving…', 'limit', () => api.saveLimit(values.amount));
  }, { signal });
}
