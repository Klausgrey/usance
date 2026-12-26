// A small template helper. Every value is escaped unless it came from html`` itself,
// so names and event titles typed by people can never become markup.
class Markup {
  constructor(text) { this.text = text; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function toText(value) {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (value instanceof Markup) return value.text;
  if (Array.isArray(value)) return value.map(toText).join('');
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

export function html(parts, ...values) {
  return new Markup(parts.reduce((out, part, i) => out + part + (i < values.length ? toText(values[i]) : ''), ''));
}

const painted = new WeakMap();

/** Puts markup in an element, only if it changed, and keeps keyboard focus on the same control. */
export function paint(element, markup) {
  const text = toText(markup);
  if (painted.get(element) === text) return false;
  const focused = element.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  element.innerHTML = text;
  painted.set(element, text);
  if (focused) element.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  return true;
}
