import '@fontsource-variable/asap';
import './styles/base.css';
import './styles/calendar.css';
import './styles/landing.css';
import './styles/landing-more.css';
import './styles/forms.css';
import { api, isSample } from './api/index.js';
import { problemText } from './lib/copy.js';
import { onActions } from './lib/dom.js';
import { demo } from './views/demo.js';
import { landing } from './views/landing.js';
import { goesOut } from './views/panel.js';
import { broken, header, notFound, notice } from './views/shell.js';
import { schedule } from './views/schedule.js';

const routes = [
  { pattern: /^\/$/, view: landing, title: 'Usance: payments you write in your calendar' },
  { pattern: /^\/demo(\/(?<id>[\w-]+))?$/, view: demo, title: 'Try it with test money, Usance' },
  { pattern: /^\/calendar$/, view: schedule, title: 'Your calendar, Usance' },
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
  // Older links. Everything they did is on the calendar now.
  if (/^\/(setup|week)$/.test(window.location.pathname)) history.replaceState(null, '', `/calendar${window.location.search}`);
  const { pathname: path, search } = window.location;
  const route = routes.find((r) => r.pattern.test(path));

  document.title = route.title;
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
  if (signal.aborted || toPart()) return;
  if (moved) {
    window.scrollTo(0, 0);
    if (!main.contains(document.activeElement)) main.focus({ preventScroll: true }); // a screen can choose its own start
  }
}

/** Goes to the part of the page that the address names, such as /#questions. */
function toPart() {
  const part = window.location.hash && document.getElementById(window.location.hash.slice(1));
  if (!part) return false;
  part.scrollIntoView();
  part.querySelector('h2')?.focus({ preventScroll: true });
  return true;
}

// Links open without loading the page again, except the privacy page, which is a page of its own.
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="/"]');
  if (!link || link.pathname === '/privacy' || link.target || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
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
