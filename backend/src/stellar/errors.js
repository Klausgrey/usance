// Turns contract error numbers into the codes the page knows. 101 and up are ours, the rest
// belong to the token contract.
const CODES = {
  6: 'payee_cannot_receive',
  9: 'permission',
  10: 'low_balance',
  11: 'frozen',
  13: 'payee_cannot_receive',
  101: 'used',
  102: 'too_early',
  103: 'window_closed',
  105: 'used',
};

/** The code for a failed dry run, or null if it wasn't the contract that said no. */
export function refusalFrom(simulation) {
  const number = simulation.error?.match(/Error\(Contract, #(\d+)\)/)?.[1];
  return number ? CODES[number] ?? null : null;
}
