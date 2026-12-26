import { html } from '../lib/html.js';

export const tick = html`<svg class="tick" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>`;

const mark = (path) => html`<svg class="tick" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${path}"/></svg>`;
/** An empty circle: still waiting for your tick. */
export const waiting = mark('M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11');
export const attention = mark('M8 2.5v6.5M8 13v.01');
export const onItsWay = mark('M2.5 8h11M9 3.5L13.5 8L9 12.5');
/** Sits at the end of a button. On hover it crosses to the start, and the arrow turns to point the way. */
export const go = html`<span class="go" aria-hidden="true"><i><svg class="tick" viewBox="0 0 16 16" width="16" height="16"><path d="M2.5 8h11M9 3.5L13.5 8L9 12.5"/></svg></i></span>`;
export const plus = mark('M8 3v10M3 8h10');
export const cross = mark('M4 4l8 8M12 4l-8 8');

const chevron = (path) => html`<svg class="tick" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="${path}"/></svg>`;
export const back = chevron('M10 3L5 8l5 5');
export const forward = chevron('M6 3l5 5-5 5');
export const down = html`<svg class="tick chevron" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>`;
