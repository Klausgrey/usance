import { html } from '../lib/html.js';
import { isAddress } from '../lib/links.js';

/** A person's name and address. Used inside a new payment and in the list of people. */
export const personFields = html`<div class="field"><label for="name">Name</label>
    <input id="name" name="name" autocomplete="off" maxlength="40" aria-describedby="name-problem">
    <p class="problem" id="name-problem"></p></div>
  <div class="field"><label for="address">Stellar address</label>
    <input id="address" name="address" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="56" aria-describedby="address-help address-problem">
    <p class="quiet" id="address-help">Starts with G and has 56 characters. Ask them for it.</p>
    <p class="problem" id="address-problem"></p></div>`;

/** What the payment is for. Used in a new payment and in the demo's. */
export const noteField = (value = '') => html`<div class="field"><label for="note">What it’s for <span class="quiet">(optional)</span></label>
    <input id="note" name="note" autocomplete="off" maxlength="80" value="${value}" aria-describedby="note-problem">
    <p class="problem" id="note-problem"></p></div>`;

function addressProblem(address) {
  if (isAddress(address)) return '';
  if (!address) return 'Paste their Stellar address.';
  if (address.length !== 56) return `This has ${address.length} ${address.length === 1 ? 'character' : 'characters'}. A full Stellar address has 56 and starts with G.`;
  return 'This isn’t a Stellar address. It should start with G, then only capital letters and the numbers 2 to 7.';
}

/** What to fix, by field. Empty words mean the field is fine. */
export const personProblems = ({ name, address }) => ({ name: name ? '' : 'Write their name.', address: addressProblem(address) });

/** Errors from the server that belong to one field, so they show beside it. */
export const FIELD_OF = { duplicate_name: 'name', bad_name: 'name', bad_address: 'address', bad_amount: 'amount', bad_note: 'note', past: 'when', demo_too_far: 'when', demo_amount: 'amount' };

/** Puts each problem beside its field, and answers whether there is none. */
export function showProblems(form, problems) {
  for (const [name, text] of Object.entries(problems)) {
    const place = form.querySelector(`#${name}-problem`);
    if (!place) continue;
    place.textContent = text;
    for (const input of form.querySelectorAll(`[aria-describedby~="${name}-problem"]`)) input.setAttribute('aria-invalid', text ? 'true' : 'false');
  }
  return !Object.values(problems).some(Boolean);
}
