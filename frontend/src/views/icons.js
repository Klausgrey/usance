import { html } from '../lib/html.js';

export const tick = html`<svg class="tick" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>`;

/** The round "paid" stamp. The words beside it say the same thing, so it is hidden from screen readers. */
export const stamp = html`<svg class="stamp" viewBox="0 0 64 64" aria-hidden="true">
  <circle cx="32" cy="32" r="29.5"/><circle cx="32" cy="32" r="24"/>
  <path d="M10 24.5h44M10 39.5h44"/>
  <text x="32" y="37" text-anchor="middle">PAID</text>
</svg>`;

const chevron = (path) => html`<svg class="tick" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="${path}"/></svg>`;
export const back = chevron('M10 3L5 8l5 5');
export const forward = chevron('M6 3l5 5-5 5');

/** The curved arrow that joins a handwritten note to the calendar. */
export const arrow = html`<svg class="arrow" viewBox="0 0 120 70" aria-hidden="true"><path d="M116 8C84 4 40 16 8 56M8 56l2-20M8 56l20-6"/></svg>`;
