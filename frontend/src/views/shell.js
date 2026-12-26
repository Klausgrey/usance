import { html, paint } from '../lib/html.js';

const link = (href, label, path) => html`<a href="${href}" ${path.startsWith(href) && html`aria-current="page"`}>${label}</a>`;

export function header(element, { me, path }) {
  paint(element, html`
    <a class="brand" href="/" data-key="home"><img src="/logo.svg" width="123" height="26" alt="Usance"></a>
    <p class="meaning">Usance: the time between agreeing to pay and paying.</p>
    <nav aria-label="Main">${link('/setup', 'Setup', path)}${me && link('/week', 'Week', path)}</nav>`);
}

export function notice(element, isSample) {
  if (isSample) paint(element, html`<p class="sample-notice"><strong>Sample data.</strong> This page isn’t connected to Stellar or Google yet, so no payment you see here is real.</p>`);
}

export function notFound(root) {
  paint(root, html`<div class="page-lost"><h1>There’s nothing at this address</h1><p>The link may be old or mistyped.</p>
    <p class="form-end"><a class="button" href="/">Go to the first page</a></p></div>`);
}

export function broken(root, message) {
  paint(root, html`<div class="page-lost"><h1>This page didn’t load</h1><p>${message}</p>
    <p class="form-end"><button type="button" class="button" data-action="reload">Try again</button><a class="button button-plain" href="/">Go to the first page</a></p></div>`);
}
