// The guide above the demo calendar. It says what to do next and marks the real button that does it.
import { html, paint } from '../lib/html.js';
import { calm } from '../lib/motion.js';
import { cross } from './icons.js';

const LETTER = 'M.5 13.5a13.5 13.5 0 0 1 27 0v46a16 16 0 0 0 32 0v-46a13.5 13.5 0 0 1 27 0v46a43 43 0 0 1-86 0Z'; // the U of the logo
const FULL = 4;

// Kept while the visitor moves between payments, and forgotten when the page is loaded again.
let isClosed = false;
let levelBefore = 0;

const frame = html`<svg class="guide-letter" viewBox="0 0 87 103" width="38" height="45" aria-hidden="true"><path d="${LETTER}"/><path class="guide-fill" d="${LETTER}"/></svg>
  <div class="guide-words" role="status"></div>
  <button type="button" class="guide-close" data-action="close-guide" data-key="close-guide" aria-label="Close the guide">${cross}</button>`;

/** What to say, how full the letter is, and which button to mark. Null when there is nothing to guide. */
function next({ payment, isWriting, isOpen, canTry }) {
  if (isWriting) return { level: 1, title: 'Write a payment.', text: 'Keep ours or change it, then press Add to calendar.', target: '#demo-payment > .button' };
  if (!payment) return { level: 1, title: 'Write a payment.', text: 'Press New payment to start.', target: '[data-key="new"]' };
  const block = `[data-key$="-${CSS.escape(payment.id)}"]`;
  switch (payment.status) {
    case 'planned':
      return { level: 2, title: 'Approve it once.', text: 'The money stays in the wallet until it’s due.', target: isOpen ? '[data-key="approve"]' : block };
    case 'approved':
    case 'sending': {
      const target = isOpen ? '[data-key="early"]' : block;
      if (payment.tries.early) return { level: 3, title: 'Refused, and no money moved.', text: 'It still goes out at its time.' };
      if (canTry) return { level: 3, title: 'Watch it pay on time.', text: 'Or press Try to pay it early, and see it refused.', target };
      return { level: 3, title: 'Watch it pay on time.', text: 'It goes out by itself.' };
    }
    case 'paid':
      return { level: FULL, title: 'Paid on time.', text: 'You approved it once, and the money left the wallet when it was due.' };
    case 'cancelled':
      return { level: FULL, title: 'Cancelled.', text: 'The money never left the wallet.' };
    default:
      return null;
  }
}

/** Draws the guide and marks its button in `root`. Call it after every draw. */
export function drawGuide(root, state) {
  const place = root.querySelector('.guide');
  const step = isClosed ? null : next(state);
  const marked = step?.target && [...root.querySelectorAll(step.target)].find((e) => e.getClientRects().length);
  for (const old of root.querySelectorAll('[data-guided]')) if (old !== marked) old.removeAttribute('data-guided');
  marked?.setAttribute('data-guided', '');

  place.hidden = !step;
  if (!step) return;
  paint(place, frame);
  paint(place.querySelector('.guide-words'), html`<p><strong>${step.title}</strong> ${step.text}</p>${step.level < FULL && html`<p class="quiet">Step ${step.level} of 3</p>`}`);
  const fill = place.querySelector('.guide-fill');
  const empty = (level) => `inset(${100 - (level / FULL) * 100}% 0 0 0)`;
  fill.style.clipPath = empty(step.level);
  if (step.level !== levelBefore && !calm()) fill.animate([{ clipPath: empty(levelBefore) }, { clipPath: empty(step.level) }], { duration: 400, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' });
  levelBefore = step.level;
}

export function closeGuide() { isClosed = true; }
