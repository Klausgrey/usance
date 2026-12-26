// Everything that talks to the Stellar network. Testnet only, on purpose.
import { BASE_FEE, Keypair, Networks, TransactionBuilder, rpc } from '@stellar/stellar-sdk';

export const PASSPHRASE = Networks.TESTNET;
export const USDC_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'; // Circle's test USDC
export const server = new rpc.Server(process.env.STELLAR_RPC_URL ?? 'https://soroban-testnet.stellar.org');

/** Stops the program if the RPC server belongs to any network except testnet. */
export async function requireTestnet() {
  const { passphrase } = await server.getNetwork();
  if (passphrase !== PASSPHRASE) throw new Error('Usance only runs on Stellar testnet. Check STELLAR_RPC_URL.');
}

export const hashOf = (transaction) => Buffer.from(transaction.hash()).toString('hex');
export const explorerUrl = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;

/** Reads a secret key from the environment. */
export function keyFrom(name) {
  const secret = process.env[name];
  if (!secret) throw new Error(`${name} is missing from the environment.`);
  return Keypair.fromSecret(secret);
}

/** Friendbot gives a new account free test XLM. An account that already exists is left alone. */
export async function ensureFunded(address) {
  try {
    await server.getAccount(address);
  } catch {
    await server.fundAddress(address);
  }
}

/** An unsigned transaction with one operation. */
export async function build(source, operation, { seconds = 60, sorobanData, fee = BASE_FEE } = {}) {
  const account = await server.getAccount(source);
  const builder = new TransactionBuilder(account, { fee, networkPassphrase: PASSPHRASE })
    .addOperation(operation)
    .setTimeout(seconds);
  if (sorobanData) builder.setSorobanData(sorobanData);
  return builder.build();
}

/** Sends a signed transaction and waits for the final result. */
export async function submit(transaction) {
  const hash = hashOf(transaction);
  const sent = await server.sendTransaction(transaction);
  if (sent.status === 'ERROR') throw Object.assign(new Error(`Stellar refused transaction ${hash}`), { hash, sent });
  const result = await server.pollTransaction(hash, { attempts: 40, sleepStrategy: () => 1000 });
  return { hash, status: result.status, result };
}

/**
 * Builds, signs, sends and waits. Throws unless the network says SUCCESS.
 * Contract calls must also be prepared, which works out their storage and fee.
 */
export async function run(signer, operation, { isContract = true } = {}) {
  const built = await build(signer.publicKey(), operation);
  const prepared = isContract ? await server.prepareTransaction(built) : built;
  prepared.sign(signer);
  const outcome = await submit(prepared);
  if (outcome.status !== 'SUCCESS') throw Object.assign(new Error(`Transaction ${outcome.hash} ended as ${outcome.status}`), outcome);
  return outcome;
}
