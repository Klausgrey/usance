/** Runs handlers[data-action] for any click inside root, until the screen is left. */
export function onActions(root, signal, handlers) {
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    handlers[button.dataset.action]?.(button);
  }, { signal });
}

/** Shows progress on a button and stops a second press while the work runs. A button with an icon marks its words with data-label. */
export async function whileBusy(button, label, work) {
  const words = button.querySelector('[data-label]') ?? button;
  const before = words.textContent;
  button.style.minWidth = `${button.offsetWidth}px`;
  button.setAttribute('aria-disabled', 'true');
  words.textContent = label;
  try {
    return await work();
  } finally {
    button.removeAttribute('aria-disabled');
    button.style.minWidth = '';
    words.textContent = before;
  }
}

/** Repeats work until the screen is left. Waits for each run to finish before the next. */
export async function repeat(ms, signal, work) {
  while (!signal.aborted) {
    await new Promise((resolve) => { setTimeout(resolve, ms); });
    if (!signal.aborted && !document.hidden) await work();
  }
}

export function announce(text) {
  document.querySelector('#announcer').textContent = text;
}
