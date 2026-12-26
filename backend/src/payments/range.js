import { Problem } from '../problem.js';

const LONGEST_VIEW_MS = 43 * 24 * 60 * 60_000; // six weeks of a month, and an hour for a clock change

/** The part of a calendar a page asked for. */
export function readRange({ from: start, to: end }) {
  const [from, to] = [new Date(start), new Date(end)];
  if (typeof start !== 'string' || typeof end !== 'string' || !(to > from) || to - from > LONGEST_VIEW_MS) throw new Problem('bad_request');
  return { from, to };
}
