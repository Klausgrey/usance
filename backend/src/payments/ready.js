// Getting a user's own wallet ready to pay: free test XLM for the fees, then room for USDC.
import { Problem } from '../problem.js';
import { USDC_ISSUER, PASSPHRASE, accountExists, build, ensureFunded, submit } from '../stellar/network.js';
import { Asset, Operation } from '../stellar/sdk.js';
import { readSigned } from './signed.js';

const SIGN_SECONDS = 300;

function walletOf(user) {
  if (!user.wallet) throw new Problem('no_wallet', { status: 409 });
  return user.wallet;
}

/** Friendbot, Stellar's free test money service, opens the account and puts XLM in it. */
export async function fundWallet(user) {
  const address = walletOf(user);
  try {
    await ensureFunded(address);
  } catch (error) {
    console.error('Friendbot:', error.message);
    throw new Problem('friendbot_down', { status: 502 });
  }
}

/** The "add USDC" transaction (Stellar calls it a trustline). It moves no money. */
export async function prepareUsdc(user) {
  const address = walletOf(user);
  if (!await accountExists(address)) throw new Problem('wallet_empty', { status: 409 });
  const transaction = await build(address, Operation.changeTrust({ asset: new Asset('USDC', USDC_ISSUER) }), { seconds: SIGN_SECONDS });
  return { xdr: transaction.toXDR(), networkPassphrase: PASSPHRASE, address };
}

/** Sends it only if it does that one thing, for that one wallet. */
export async function submitUsdc(user, signedXdr) {
  const transaction = readSigned(signedXdr);
  const [operation, ...others] = transaction.operations;
  const isOurs = transaction.source === walletOf(user) && !others.length && !operation.source && operation.type === 'changeTrust'
    && operation.line.code === 'USDC' && operation.line.issuer === USDC_ISSUER;
  if (!isOurs) throw new Problem('wallet_failed');
  const { status } = await submit(transaction);
  if (status === 'NOT_FOUND') throw new Problem('unknown_result', { status: 409 });
  if (status !== 'SUCCESS') throw new Problem('server', { status: 502 });
}
