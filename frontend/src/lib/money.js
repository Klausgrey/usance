// USDC and XLM both have 7 decimal places. Amounts travel as strings and are
// calculated with BigInt, never with floating point numbers.
const DECIMALS = 7;

export function isAmount(text) {
  return /^\d{1,12}(\.\d{1,7})?$/.test(text) && toUnits(text) > 0n;
}

export function toUnits(text) {
  const [whole, part = ''] = String(text).split('.');
  return BigInt(whole + part.padEnd(DECIMALS, '0'));
}

export function fromUnits(units) {
  const digits = units.toString().padStart(DECIMALS + 1, '0');
  const part = digits.slice(-DECIMALS).replace(/0+$/, '');
  return digits.slice(0, -DECIMALS) + (part && `.${part}`);
}

/** "20" stays "20", "0.1" becomes "0.10". */
export function showAmount(text) {
  const [whole, part = ''] = fromUnits(toUnits(text)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return part ? `${grouped}.${part.padEnd(2, '0')}` : grouped;
}

/** What is left of a limit, never below zero. */
export function remaining(limit, used) {
  const left = toUnits(limit) - toUnits(used);
  return fromUnits(left > 0n ? left : 0n);
}
