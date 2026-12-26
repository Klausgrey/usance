import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/shantell-sans';
import './style.css';
import { api, isSample } from './api/index.js';
import { problemText } from './lib/copy.js';
import { onActions } from './lib/dom.js';
import { demo } from './views/demo.js';
import { landing } from './views/landing.js';
import { goesOut } from './views/panel.js';
import { setup } from './views/setup.js';
import { broken, header, notFound, notice } from './views/shell.js';
import { week } from './views/week.js';

const routes = [
  { pattern: /^\/$/, view: landing, title: 'Usance: your calendar is your wallet' },
  { pattern: /^\/demo\/(?<id>[\w-]+)$/, view: demo, title: 'Test payment, Usance' },
  { pattern: /^\/setup$/, view: setup, title: 'Setup, Usance' },
  { pattern: /^\/week$/, view: week, title: 'Your week, Usance' },
  { pattern: /./, view: notFound, title: 'Page not found, Usance' },
];

const main = document.querySelector('#main');
const top = document.querySelector('#header');
let leave = new AbortController();
let config;
let me = null;

function navigate(url) {
  history.pushState(null, '', url);
  return show({ moved: true });
}

async function show({ moved = false } = {}) {
  leave.abort();
  leave = new AbortController();
  const { signal } = leave;
  const { pathname: path, search } = window.location;
  const route = routes.find((r) => r.pattern.test(path));

  document.title = route.title;
  document.body.classList.toggle('on-landing', route.view === landing);
  header(top, { me, path });
  try {
    await route.view(main, {
      config, me, signal, navigate,
      params: path.match(route.pattern).groups ?? {},
      query: new URLSearchParams(search),
      updateMe: (next) => { me = next; header(top, { me, path }); },
    });
  } catch (error) {
    if (signal.aborted) return;
    if (!error.code) console.error(error);
    broken(main, problemText(error));
    onActions(main, signal, { reload: () => window.location.reload() });
  }
  if (moved && !signal.aborted) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="/"]');
  if (!link || link.target || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.getAttribute('href'));
});
window.addEventListener('popstate', () => show());

// Keeps every countdown on the page moving without redrawing anything else.
setInterval(() => {
  for (const element of document.querySelectorAll('[data-countdown]')) {
    element.textContent = goesOut(element.dataset.countdown);
  }
}, 1000);

notice(document.querySelector('#notice'), isSample);
header(top, { me, path: window.location.pathname });
// The first page needs nothing from the server to be read, so it doesn't wait for it.
if (window.location.pathname === '/') show();
[config, me] = await Promise.all([
  api.getConfig().catch(({ code }) => ({ google: false, demo: { available: false, reason: { code } } })),
  api.getMe().catch(() => null),
]);
show();
