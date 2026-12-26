// Makes the two server keys for testnet, saves them in backend/.env and gets them ready:
//   FEE_SECRET   holds test XLM only and pays network fees
//   DEMO_SECRET  our own demo wallet, used only by the judge demo
// Keys that already exist are kept. Only public addresses are printed.
//
//   cd backend && npm run keys
import { appendFile, chmod } from 'node:fs/promises';
import { Asset, Keypair, Operation } from '../backend/src/stellar/sdk.js';
import { USDC_ISSUER, ensureFunded, requireTestnet, run, server } from '../backend/src/stellar/network.js';

const ENV_FILE = new URL('../backend/.env', import.meta.url);
const usdc = new Asset('USDC', USDC_ISSUER);

async function key(name) {
  if (process.env[name]) return Keypair.fromSecret(process.env[name]);
  const made = Keypair.random();
  await appendFile(ENV_FILE, `${name}=${made.secret()}\n`, { mode: 0o600 });
  await chmod(ENV_FILE, 0o600);
  return made;
}

await requireTestnet();
const fee = await key('FEE_SECRET');
const demo = await key('DEMO_SECRET');
await Promise.all([fee, demo].map((k) => ensureFunded(k.publicKey())));

// A trustline is an account's one time permission to hold a token such as USDC.
const canHoldUsdc = await server.getTrustline(demo.publicKey(), usdc).then(() => true, () => false);
if (!canHoldUsdc) await run(demo, Operation.changeTrust({ asset: usdc }), { isContract: false });

console.log(`Fee account:  ${fee.publicKey()}`);
console.log(`Demo wallet:  ${demo.publicKey()} (ready to receive test USDC)`);
