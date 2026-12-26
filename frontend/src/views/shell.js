import { html, paint } from '../lib/html.js';
import { go } from './icons.js';

const link = (href, label, path) => html`<a href="${href}" ${path.startsWith(href) && html`aria-current="page"`}>${label}</a>`;

const isSetUp = (me) => Boolean(me?.google === 'ok' && me.wallet && me.people.length);

/** Setup is a button until it is finished, because nothing works without it. After that it is a plain link. */
export function header(element, { me, path }) {
  paint(element, html`
    <a class="brand" href="/" data-key="home"><img src="/logo.svg" width="123" height="26" alt="Usance"></a>
    <nav aria-label="Main">${me && link('/week', 'Week', path)}${isSetUp(me) || path.startsWith('/setup')
      ? link('/setup', 'Setup', path)
      : html`<a class="button button-dark button-go" href="/setup" data-key="set-up"><span data-label>${me ? 'Finish setup' : html`Set up<span class="wide-only"> your calendar</span>`}</span>${go}</a>`}</nav>`);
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
