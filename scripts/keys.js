// Shows the public addresses of the server's testnet keys, making the keys first if needed.
//
//   cd backend && npm run keys                      ready for test XLM
//   cd backend && DEMO_ASSET=USDC npm run keys      also ready to hold test USDC
import { loadKeys, prepareAccounts } from '../backend/src/keys.js';
import { requireTestnet } from '../backend/src/stellar/network.js';

await requireTestnet();
const { keys } = await loadKeys();
await prepareAccounts(keys);
console.log(`Fee account:       ${keys.fee.publicKey()}`);
console.log(`Demo wallet:       ${keys.demo.publicKey()}`);
console.log(`Demo payee, Bola:  ${keys.demoPayee.publicKey()}`);
