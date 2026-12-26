// Deploys two copies of the contract to testnet, one for test XLM and one for test USDC,
// and writes their addresses to deployments.json.
//
//   cd contract && stellar contract build
//   cd ../backend && npm run deploy:contract && npm run prove:contract
//
// Run the proof straight after. The first `schedule` on new code also pays to keep that
// code stored for about six months (11.6 test XLM on 26 December 2026), so let it be ours.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { Address, Asset, Keypair, Operation, scValToNative } from '../backend/src/stellar/sdk.js';
import { PASSPHRASE, USDC_ISSUER, ensureFunded, explorerUrl, requireTestnet, run } from '../backend/src/stellar/network.js';

const WASM = new URL('../contract/target/wasm32v1-none/release/usance.wasm', import.meta.url);
const OUTPUT = new URL('../deployments.json', import.meta.url);

await requireTestnet();
const wasm = await readFile(WASM);
const wasmHash = createHash('sha256').update(wasm).digest('hex');

// The contract has no owner, so the account that deploys it has no power afterwards
// and its key doesn't need to be kept.
const deployer = Keypair.random();
await ensureFunded(deployer.publicKey());

const upload = await run(deployer, Operation.uploadContractWasm({ wasm }));
console.log(`Code uploaded, ${wasm.length} bytes: ${explorerUrl(upload.hash)}`);

const deployments = { network: 'testnet', wasmHash, contracts: {} };
for (const asset of [Asset.native(), new Asset('USDC', USDC_ISSUER)]) {
  const token = asset.contractId(PASSPHRASE);
  const { hash, result } = await run(deployer, Operation.createCustomContract({
    address: new Address(deployer.publicKey()),
    wasmHash: Buffer.from(wasmHash, 'hex'),
    constructorArgs: [new Address(token).toScVal()],
  }));
  const name = asset.isNative() ? 'XLM' : asset.getCode();
  const id = scValToNative(result.returnValue);
  deployments.contracts[name] = { id, token, deployTx: hash };
  console.log(`${name} copy ${id}: ${explorerUrl(hash)}`);
}

await writeFile(OUTPUT, `${JSON.stringify(deployments, null, 2)}\n`);
console.log('Saved to deployments.json');
