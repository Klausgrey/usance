// The only file that talks to a wallet. The key stays inside the wallet: this page
// sends it a transaction and gets a signed copy back.
import { Problem } from './problem.js';

const TESTNET = 'Test SDF Network ; September 2015';

let ready;

/** Loads the wallet code the first time it's needed, because it is large. */
function loadKit() {
  ready ??= (async () => {
    const [{ StellarWalletsKit }, { VarialModule }, { xBullModule }, { AlbedoModule }] = await Promise.all([
      import('@creit.tech/stellar-wallets-kit/sdk'),
      import('@creit.tech/stellar-wallets-kit/modules/varial'),
      import('@creit.tech/stellar-wallets-kit/modules/xbull'),
      import('@creit.tech/stellar-wallets-kit/modules/albedo'),
    ]);
    StellarWalletsKit.init({
      network: TESTNET,
      modules: [new VarialModule(), new xBullModule(), new AlbedoModule()],
    });
    return StellarWalletsKit;
  })().catch((error) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

function toProblem(error) {
  if (error instanceof Problem) return error;
  const text = String(error?.message ?? error);
  if (/reject|declin|denied|closed|cancel/i.test(text)) return new Problem('wallet_declined');
  if (/not (installed|available|found|connected)/i.test(text)) return new Problem('wallet_missing');
  return new Problem('wallet_failed');
}

export async function connect() {
  try {
    const kit = await loadKit();
    const { address } = await kit.authModal();
    return address;
  } catch (error) {
    // Connecting signs and sends nothing, so it has its own words.
    const problem = toProblem(error);
    throw new Problem({ wallet_declined: 'connect_closed', wallet_failed: 'connect_failed' }[problem.code] ?? problem.code);
  }
}

export async function sign(xdr, { networkPassphrase, address }) {
  if (networkPassphrase !== TESTNET) throw new Problem('wallet_failed');
  try {
    const kit = await loadKit();
    // After a page reload the kit may have forgotten the wallet, so ask again.
    const current = await kit.getAddress().catch(() => kit.authModal());
    if (current.address !== address) throw new Problem('wrong_wallet');
    const { signedTxXdr } = await kit.signTransaction(xdr, { networkPassphrase, address });
    return signedTxXdr;
  } catch (error) {
    throw toProblem(error);
  }
}
