import { announce } from '../lib/dom.js';
import { calm, scatter, spring } from '../lib/motion.js';

/*
 * The typed line becomes the event. The idea comes from Fantastical, where a typed sentence splits
 * and its words travel to the fields they fill. Other sources, and what each one gave, are in DESIGN.md.
 */

const LAND = spring(420, 25);
const SOFT = spring(260, 26);
const NUDGE = spring(300, 15);
const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';

const still = Symbol('stopped');

/** Plays the example payment when the stage is on screen. Returns what "Play it again" does. */
export function playStage(stage, signal, wait = 0) {
  const $ = (selector) => stage.querySelector(selector);
  const hold = $('.hold');
  const bola = $('.bola');
  let run = 0;
  let approve = null; // set while the block waits for an OK

  /** Centre of an element, measured from the stage. */
  const centre = (element) => {
    const box = element.getBoundingClientRect();
    const from = stage.getBoundingClientRect();
    return { x: box.left - from.left + box.width / 2, y: box.top - from.top + box.height / 2, width: box.width, height: box.height, left: box.left - from.left, top: box.top - from.top };
  };

  function clear() {
    run += 1;
    approve = null;
    for (const animation of stage.getAnimations({ subtree: true })) animation.cancel();
    stage.querySelectorAll('.flying').forEach((element) => element.remove());
    $('.bits').replaceChildren();
    stage.classList.remove('is-pressed', 'is-split');
  }

  /** Each word keeps its own curve: across at one speed, down on a spring. Together they make an arc. */
  function fly(word, target, delay) {
    const from = centre(word);
    const to = centre(target);
    const size = parseFloat(getComputedStyle(word).fontSize) / parseFloat(getComputedStyle(target).fontSize);
    const outer = document.createElement('span');
    const inner = document.createElement('span');
    outer.className = 'flying';
    outer.style.cssText = `left:${to.left}px;top:${to.top}px;width:${to.width}px`;
    inner.style.font = getComputedStyle(target).font;
    inner.textContent = word.textContent;
    outer.append(inner);
    stage.append(outer);
    const options = { delay, fill: 'both' };
    outer.animate([{ transform: `translateX(${from.left - to.left}px)` }, { transform: 'none' }], { ...options, duration: 560, easing: IN_OUT });
    return inner.animate([
      { transform: `translateY(${from.top - to.top}px) scale(${size})` },
      { transform: 'none' },
    ], { ...options, ...SOFT }).finished.then(() => outer.remove());
  }

  /** The blocks around the landing give way a little and come back, nearest first. */
  function ripple(strength) {
    const from = centre(bola);
    for (const element of stage.querySelectorAll('.stage-other')) {
      const to = centre(element);
      if (!to.width) continue;
      const [x, y] = [to.x - from.x, to.y - from.y];
      const far = Math.hypot(x, y);
      const push = strength * Math.max(0.25, 1 - far / 900);
      element.animate([{ transform: 'none' }, { transform: `translate(${(x / far) * push}px, ${(y / far) * push}px)`, offset: 0.12, easing: 'ease-out' }, { transform: 'none' }],
        { duration: NUDGE.duration * 0.8, delay: far * 0.22, easing: OUT });
    }
  }

  /** What is happening, in words, where the typed line was. */
  const say = (name) => $(`.line-${name}`).animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: OUT, fill: 'backwards' });

  async function play() {
    clear();
    const me = run;
    const check = () => { if (me !== run || signal.aborted) throw still; };
    const pause = async (ms) => { await new Promise((done) => { setTimeout(done, ms); }); check(); };
    const done = async (...animations) => { await Promise.allSettled(animations.map((a) => a.finished ?? a)); check(); };

    // 1. The line is typed.
    const words = [...stage.querySelectorAll('[data-word]')];
    const text = words.map((word) => word.dataset.text ??= word.textContent);
    words.forEach((word) => { word.textContent = ''; });
    stage.dataset.step = 'typing';
    await pause(350);
    for (const [i, word] of words.entries()) {
      for (let n = 1; n <= text[i].length; n += 1) {
        word.textContent = text[i].slice(0, n);
        await pause(text[i][n - 1] === ' ' ? 60 : 30);
      }
      if (i === 0) await pause(90);
    }
    await pause(300);

    // 2. It is read: what to pay moves away from when.
    stage.classList.add('is-split');
    stage.dataset.step = 'reading';
    await pause(620);

    // 3. The words leave for Friday at 2, and the block opens under them.
    const targets = [$('[data-land="title"]'), $('[data-land="time"]')];
    const flights = words.map((word, i) => fly(word, targets[i], i * 90));
    stage.dataset.step = 'flying';
    await pause(300);
    bola.animate([{ opacity: 0, transform: 'scale(0.86)' }, { opacity: 1, offset: 0.12 }, { opacity: 1, transform: 'none' }], { ...LAND, fill: 'backwards' });
    stage.dataset.step = 'landing';
    await pause(150);
    ripple(16);
    await done(...flights);
    say('wait');

    // 4. It waits for an OK. Press the button, or watch it being pressed.
    stage.dataset.step = 'written';
    hold.hidden = false;
    hold.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], LAND);
    await new Promise((ok) => {
      approve = ok;
      setTimeout(() => { if (approve === ok) press(); }, 1300);
    });
    check();
    approve = null;

    // 5. Approved: blue spreads from the button.
    spread('approved');
    stage.dataset.step = 'approved';
    const focused = document.activeElement === hold;
    hold.hidden = true;
    if (focused) stage.parentElement.querySelector('[data-action="replay"]').focus({ preventScroll: true });
    if (stage.dataset.touched) announce('Approved. This is an example, nothing was sent.');
    bola.animate([{ transform: 'scale(0.965)' }, { transform: 'none' }], LAND);
    ripple(8);
    say('ok');
    await pause(450);

    // 6. Time passes, from Thursday to Friday at 2.
    await done(sweep());

    // 7. Paid.
    stage.dataset.step = 'paid';
    spread('paid');
    bola.animate([{ transform: 'none' }, { transform: 'scale(1.06)', offset: 0.14, easing: 'ease-out' }, { transform: 'none' }], { duration: 620, easing: OUT });
    ripple(22);
    const { x, top } = centre(bola);
    scatter($('.bits'), { x, y: top + 20 });
    $('.line-paid').animate([{ opacity: 0, transform: 'translateY(18px) scale(0.94)' }, { opacity: 1, offset: 0.2 }, { opacity: 1, transform: 'none' }], { ...LAND, delay: 160, fill: 'backwards' });
    stage.querySelectorAll('.reel > span').forEach((reel, i) => {
      const end = i === 0 ? 2 : 10; // "20": the second reel goes all the way round to 0
      reel.animate([{ transform: 'none' }, { transform: `translateY(${-end}em)` }], { ...SOFT, duration: 1000 + i * 260, delay: 260, fill: 'both' });
    });
  }

  /** The block and the backdrop take the new colour, spreading out from the same place. */
  function spread(name) {
    const from = centre(bola);
    const box = bola.getBoundingClientRect();
    const [x, y] = [box.width / 2, box.height - 26];
    const grow = (element, cx, cy, options) => element.animate(
      [{ clipPath: `circle(0px at ${cx}px ${cy}px)` }, { clipPath: `circle(${Math.hypot(stage.clientWidth, stage.clientHeight)}px at ${cx}px ${cy}px)` }],
      { fill: 'backwards', ...options },
    );
    bola.querySelector(`.coat-${name}`).animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${Math.hypot(box.width, box.height)}px at ${x}px ${y}px)` }], { duration: 420, easing: OUT, fill: 'backwards' });
    grow(stage.querySelector(`.stage-wash-${name}`), from.x, from.y, { duration: 1100, easing: IN_OUT });
  }

  /** The line that shows the time runs down Thursday, then down Friday until it touches the block. */
  function sweep() {
    const now = $('.stage-now');
    const body = $('.sheet-body');
    const place = (day, row) => {
      const head = stage.querySelector(`.sheet-days [data-day="${day}"]`);
      const left = head.getBoundingClientRect().left - body.getBoundingClientRect().left;
      return { left, y: (row * body.clientHeight) / 5, width: head.offsetWidth };
    };
    const [a, b, c, d] = [place(4, 0.7), place(4, 5), place(5, 0), place(5, 2)];
    now.style.width = `${c.width}px`;
    const move = (from, to, duration, easing) => now.animate(
      [{ transform: `translate(${from.left}px, ${from.y}px)`, opacity: 1 }, { transform: `translate(${to.left}px, ${to.y}px)`, opacity: 1 }], { duration, easing, fill: 'both' });
    return move(a, b, 480, 'cubic-bezier(0.5, 0, 0.9, 0.6)').finished
      .then(() => move(c, d, 480, 'cubic-bezier(0.2, 0.6, 0.3, 1)').finished);
  }

  /** One press approves, the same as in the app. Blue runs across the button, then takes the block. */
  function press() {
    if (!approve) return;
    const done = approve;
    approve = null;
    stage.classList.add('is-pressed');
    $('.hold-fill').animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }], { duration: 340, easing: IN_OUT, fill: 'both' })
      .finished.then(() => { stage.classList.remove('is-pressed'); done(); }, done);
  }
  hold.addEventListener('click', () => { stage.dataset.touched = 'yes'; press(); }, { signal });

  const start = () => {
    hold.hidden = true;
    play().catch((error) => { if (error !== still) throw error; });
  };

  // The page is drawn again when the server answers. Waiting a moment for that stops the line being typed twice.
  if (!calm() && (!stage.dataset.seen || stage.dataset.step !== 'paid')) {
    stage.dataset.step = 'ready';
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watcher.disconnect();
      stage.dataset.seen = 'yes';
      start();
    }, { threshold: 0.35 });
    const soon = setTimeout(() => watcher.observe(stage), wait);
    signal.addEventListener('abort', () => { clearTimeout(soon); watcher.disconnect(); }, { once: true });
  }
  signal.addEventListener('abort', clear, { once: true });

  return () => {
    delete stage.dataset.touched;
    if (calm()) { announce('Written, approved, then paid at 2:00 pm. This is an example.'); return; }
    start();
  };
}
