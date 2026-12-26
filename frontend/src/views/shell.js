import { html, paint } from '../lib/html.js';

const link = (href, label, path) => html`<a href="${href}" ${path.startsWith(href) && html`aria-current="page"`}>${label}</a>`;

export function header(element, { me, path }) {
  paint(element, html`
    <div class="brand"><a href="/" data-key="home">Usance</a><p>Usance: the time between agreeing to pay and paying.</p></div>
    <nav aria-label="Main">${me && link('/week', 'Week', path)}${link('/setup', 'Setup', path)}</nav>`);
}

export function notice(element, isSample) {
  if (isSample) paint(element, html`<p class="sample-notice"><strong>Sample data.</strong> This page isn’t connected to Stellar or Google yet, so no payment you see here is real.</p>`);
}

export function notFound(root) {
  paint(root, html`<div class="page-top"><h1>There’s nothing at this address</h1><p>The link may be old or mistyped.</p><p><a class="button" href="/">Go to the first page</a></p></div>`);
}

export function broken(root, message) {
  paint(root, html`<div class="page-top"><h1>This page didn’t load</h1><p>${message}</p><p><button type="button" class="button" data-action="reload">Try again</button></p></div>`);
}
