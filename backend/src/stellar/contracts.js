// The deployed contract addresses, one per token.
import { readFileSync } from 'node:fs';

const { network, contracts } = JSON.parse(readFileSync(new URL('../../../deployments.json', import.meta.url), 'utf8'));
if (network !== 'testnet') throw new Error('deployments.json must be for testnet');

export function contractFor(asset) {
  const contract = contracts[asset];
  if (!contract) throw new Error(`No ${asset} contract in deployments.json`);
  return contract; // { id, token }
}
