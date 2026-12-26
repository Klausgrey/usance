// The server's own testnet keys. None of them belongs to a user.
//   FEE_SECRET         pays network fees for `execute`. Holds test XLM only.
//   DEMO_SECRET        our demo wallet, used only in the judge demo.
//   DEMO_PAYEE_SECRET  "Bola" in the judge demo.
//   TOKEN_KEY          not a Stellar key. It encrypts Google refresh tokens in the database.
// Keys come from the environment. Any that are missing are made once and kept in KEYS_FILE.
import { randomBytes } from 'node:crypto';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { config } from './config.js';
import { Asset, Keypair, Operation } from './stellar/sdk.js';
import { USDC_ISSUER, ensureFunded, run, server } from './stellar/network.js';

const NAMES = { fee: 'FEE_SECRET', demo: 'DEMO_SECRET', demoPayee: 'DEMO_PAYEE_SECRET' };

async function readSaved() {
  try {
    return JSON.parse(await readFile(config.keysFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error; // never replace a file we couldn't read
  }
}

export async function loadKeys() {
  const saved = await readSaved();
  let made = false;
  const keys = {};
  for (const [key, name] of Object.entries(NAMES)) {
    if (!process.env[name] && !saved[name]) {
      saved[name] = Keypair.random().secret();
      made = true;
    }
    keys[key] = Keypair.fromSecret(process.env[name] || saved[name]);
  }
  if (!process.env.TOKEN_KEY && !saved.TOKEN_KEY) {
    saved.TOKEN_KEY = randomBytes(32).toString('hex');
    made = true;
  }
  if (made) {
    await mkdir(dirname(config.keysFile), { recursive: true });
    await writeFile(config.keysFile, `${JSON.stringify(saved, null, 2)}\n`, { mode: 0o600 });
    await chmod(config.keysFile, 0o600);
  }
  return { keys, tokenKey: process.env.TOKEN_KEY || saved.TOKEN_KEY };
}

/** A trustline is an account's one time permission to hold a token such as USDC. */
async function ensureCanHoldUsdc(key) {
  const usdc = new Asset('USDC', USDC_ISSUER);
  const ready = await server.getTrustline(key.publicKey(), usdc).then(() => true, () => false);
  if (!ready) await run(key, Operation.changeTrust({ asset: usdc }), { isContract: false });
}

/** Gives new accounts free test XLM, and lets the demo accounts hold USDC if the demo uses it. */
export async function prepareAccounts(keys) {
  await Promise.all(Object.values(keys).map((key) => ensureFunded(key.publicKey())));
  if (config.demo.asset === 'USDC') await Promise.all([keys.demo, keys.demoPayee].map(ensureCanHoldUsdc));
}
