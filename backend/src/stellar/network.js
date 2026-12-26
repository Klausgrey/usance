// Everything that talks to the Stellar network. Testnet only, on purpose.
import { BASE_FEE, Networks, TransactionBuilder, rpc } from './sdk.js';

export const PASSPHRASE = Networks.TESTNET;
export const USDC_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'; // Circle's test USDC
export const server = new rpc.Server(process.env.STELLAR_RPC_URL || 'https://soroban-testnet.stellar.org');

/** The public test server is sometimes too busy to answer. These answers mean "ask again soon". */
const isBusy = (error) => error?.code === -32004 || [429, 503].includes(error?.response?.status);

/** Asks again a few times if the server is busy. Only for work that is safe to repeat. */
export async function patiently(work) {
  for (let wait = 500; ; wait *= 2) {
    try {
      return await work();
    } catch (error) {
      if (!isBusy(error) || wait > 4000) throw error;
      await new Promise((resolve) => { setTimeout(resolve, wait); });
    }
  }
}

/** Stops the program if the RPC server belongs to any network except testnet. */
export async function requireTestnet() {
  const { passphrase } = await patiently(() => server.getNetwork());
  if (passphrase !== PASSPHRASE) throw new Error('Usance only runs on Stellar testnet. Check STELLAR_RPC_URL.');
}

export const hashOf = (transaction) => Buffer.from(transaction.hash()).toString('hex');
export const explorerUrl = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;

/** Friendbot gives a new account free test XLM. An account that already exists is left alone. */
export async function ensureFunded(address) {
  const exists = await server.getAccount(address).then(() => true, () => false);
  if (!exists) await server.fundAddress(address);
}

/** False only when the network says there is no such account. A lost connection still throws. */
export async function accountExists(address) {
  try {
    await server.getAccount(address);
    return true;
  } catch (error) {
    if (/not found/i.test(error.message)) return false;
    throw error;
  }
}

/** An unsigned transaction with one operation. The network drops it after `seconds`. */
export async function build(source, operation, { seconds = 60, sorobanData, fee = BASE_FEE } = {}) {
  const account = await patiently(() => server.getAccount(source));
  const builder = new TransactionBuilder(account, { fee, networkPassphrase: PASSPHRASE })
    .addOperation(operation)
    .setTimeout(seconds);
  if (sorobanData) builder.setSorobanData(sorobanData);
  return builder.build();
}

/** When a transaction stops being valid. After this it can never go through. */
export const validUntil = (transaction) => new Date(Number(transaction.timeBounds.maxTime) * 1000);

/**
 * Sends a signed transaction and waits for the final result: SUCCESS, FAILED, NOT_FOUND
 * (not known yet) or REFUSED (the network never accepted it).
 */
export async function submit(transaction) {
  const hash = hashOf(transaction);
  // Sending the same signed transaction again is safe: the network accepts each one only once.
  const sent = await patiently(() => server.sendTransaction(transaction));
  if (sent.status === 'ERROR') return { hash, status: 'REFUSED', result: sent };
  const result = await server.pollTransaction(hash, { attempts: 40, sleepStrategy: () => 1000 });
  return { hash, status: result.status, result };
}

/**
 * What became of a transaction we sent earlier: SUCCESS, FAILED, PENDING (could still go
 * through), EXPIRED (never happened and never will) or UNKNOWN (too long ago for this RPC
 * server to remember, so its silence proves nothing).
 */
export async function lookUp(hash, until) {
  const found = await server.getTransaction(hash);
  if (found.status !== 'NOT_FOUND') return { status: found.status, result: found };
  const deadline = new Date(until).getTime() / 1000;
  if (Number(found.oldestLedgerCloseTime) > deadline - 600) return { status: 'UNKNOWN' };
  return { status: Number(found.latestLedgerCloseTime) > deadline ? 'EXPIRED' : 'PENDING' };
}

/** A dry run said no. `simulation` holds the network's answer. */
export class Refused extends Error {
  constructor(simulation) {
    super(simulation.error);
    this.name = 'Refused';
    this.simulation = simulation;
  }
}

/** Builds a contract call and does a dry run, which also works out its storage and fee. */
export async function prepare(source, operation, options) {
  const built = await build(source, operation, options);
  const simulation = await patiently(() => server.simulateTransaction(built));
  if (rpc.Api.isSimulationError(simulation)) throw new Refused(simulation);
  return rpc.assembleTransaction(built, simulation).build();
}

/** Builds, signs, sends and waits, all in one. Throws unless the network says SUCCESS. */
export async function run(signer, operation, { isContract = true } = {}) {
  const transaction = await (isContract ? prepare : build)(signer.publicKey(), operation);
  transaction.sign(signer);
  const outcome = await submit(transaction);
  if (outcome.status !== 'SUCCESS') throw Object.assign(new Error(`Transaction ${outcome.hash} ended as ${outcome.status}`), outcome);
  return outcome;
}
