import { announce } from '../lib/dom.js';

const STATES = ['planned', 'approved', 'paid'];
const LABELS = {
  planned: 'Example: Pay Bola 20 USDC, Friday 2:00 pm. Needs your OK. Press to approve it.',
  approved: 'Example: Pay Bola 20 USDC, Friday 2:00 pm. Approved. Press to skip to Friday.',
  paid: 'Example: Pay Bola 20 USDC. Paid at 2:00 pm. Press to start again.',
};
const SAID = {
  planned: 'Written. It needs your OK.',
  approved: 'Approved. The money stays in your wallet until Friday.',
  paid: 'Paid at 2:00 pm. This is an example, nothing was sent.',
};

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let arrived = false;

/** Blocks fly into the week the first time the page is opened, and never again on this visit. */
export function arrive(root) {
  if (arrived) return;
  arrived = true;
  const week = root.querySelector('.land-week');
  week.classList.add('is-arriving');
  // Without this, a block hidden at one width would fly in again when the window is resized.
  Promise.allSettled(week.getAnimations({ subtree: true }).map((animation) => animation.finished))
    .then(() => week.classList.remove('is-arriving'));
}

/**
 * The big block. It plays once when it comes into view, unless the visitor presses it first.
 * Progress is kept on the element, so a second call carries on from the same place.
 * Returns what a press does.
 */
export function playStory(root, signal) {
  const story = root.querySelector('.land-story');
  const button = story.querySelector('.land-big');
  let timer;

  const show = (state) => {
    story.dataset.state = state;
    story.classList.toggle('is-typing', state === 'planned');
    button.setAttribute('aria-label', LABELS[state]);
  };
  const later = (ms, work) => { timer = setTimeout(work, ms); };
  const carryOn = () => {
    if (story.dataset.state === 'planned') later(1700, () => { show('approved'); carryOn(); });
    else if (story.dataset.state === 'approved') later(1700, () => { show('paid'); story.dataset.auto = 'done'; });
  };

  if (!story.dataset.auto) {
    const quiet = still();
    story.dataset.auto = quiet ? 'done' : 'waiting';
    button.setAttribute('aria-label', LABELS.planned);
    if (quiet) show('paid');
  }
  if (story.dataset.auto === 'playing') carryOn();

  // Starts when the block reaches the middle half of the window.
  const watcher = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    watcher.disconnect();
    if (story.dataset.auto !== 'waiting') return;
    story.dataset.auto = 'playing';
    show('planned');
    carryOn();
  }, { rootMargin: '-25% 0px' });
  if (story.dataset.auto === 'waiting') watcher.observe(button);

  // Blue spreads from the point that was pressed.
  button.addEventListener('pointerdown', (event) => {
    if (story.dataset.state !== 'planned') return;
    const box = button.getBoundingClientRect();
    button.style.setProperty('--px', `${event.clientX - box.left}px`);
    button.style.setProperty('--py', `${event.clientY - box.top}px`);
  }, { signal });

  signal.addEventListener('abort', () => { clearTimeout(timer); watcher.disconnect(); }, { once: true });

  return () => {
    clearTimeout(timer);
    watcher.disconnect();
    story.dataset.auto = 'done';
    const state = STATES[(STATES.indexOf(story.dataset.state) + 1) % STATES.length];
    show(state);
    announce(SAID[state]);
  };
}
