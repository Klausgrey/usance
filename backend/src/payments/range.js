import { Problem } from '../problem.js';

const LONGEST_VIEW_MS = 43 * 24 * 60 * 60_000; // six weeks of a month, and an hour for a clock change

/** When a new payment is due. `furthest` is how far ahead it may be, and `code` is what to say if it's further. */
export function readDue(at, furthest, code = 'too_far') {
  const dueAt = new Date(at);
  dueAt.setMilliseconds(0); // neither Google nor the contract keeps them
  if (typeof at !== 'string' || Number.isNaN(dueAt.getTime())) throw new Problem('bad_request');
  if (dueAt <= Date.now()) throw new Problem('past');
  if (dueAt > Date.now() + furthest) throw new Problem(code);
  return dueAt;
}

/** The part of a calendar a page asked for. */
export function readRange({ from: start, to: end }) {
  const [from, to] = [new Date(start), new Date(end)];
  if (typeof start !== 'string' || typeof end !== 'string' || !(to > from) || to - from > LONGEST_VIEW_MS) throw new Problem('bad_request');
  return { from, to };
}
