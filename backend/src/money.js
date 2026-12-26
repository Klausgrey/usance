// Amounts are BigInt units inside the server and strings such as "0.1" outside it.
const DECIMALS = 7;

export function toUnits(text) {
  if (!/^\d{1,12}(\.\d{1,7})?$/.test(text)) throw new Error(`Not an amount: ${text}`);
  const [whole, part = ''] = text.split('.');
  return BigInt(whole + part.padEnd(DECIMALS, '0'));
}

/** An amount someone typed, or 0n if it isn't one. The same shape as a title in calendar/read.js. */
export const readAmount = (text) => (typeof text === 'string' && /^\d{1,9}(\.\d{1,7})?$/.test(text) ? toUnits(text) : 0n);

export function fromUnits(units) {
  const digits = BigInt(units).toString().padStart(DECIMALS + 1, '0');
  const part = digits.slice(-DECIMALS).replace(/0+$/, '');
  return digits.slice(0, -DECIMALS) + (part && `.${part}`);
}
