// The optional words that say what a payment is for. In Google they are the event's description, which holds HTML.
import { Problem } from './problem.js';

const LONGEST = 80;
const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&amp;': '&' };

const tidy = (text) => text.trim().replace(/\s+/g, ' ');

/** A note from a form. Answers null if it was left empty. */
export function cleanNote(note) {
  if (note === undefined || note === null) return null;
  if (typeof note !== 'string') throw new Problem('bad_note');
  const clean = tidy(note);
  if ([...clean].length > LONGEST) throw new Problem('bad_note');
  return clean || null;
}

export const toDescription = (note) => note.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** The note in an event's description. A long one is cut, because people keep other things there too. */
export function fromDescription(description) {
  const text = tidy((description ?? '').replace(/<[^>]*>/g, ' ').replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (found) => ENTITIES[found]));
  const letters = [...text];
  return (letters.length > LONGEST ? `${letters.slice(0, LONGEST - 1).join('').trimEnd()}…` : text) || null;
}
