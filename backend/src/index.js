// Starts everything in one process: database, keys, web server and payment loop.
import { config } from './config.js';
import { migrate, pool } from './db.js';
import { createDemo } from './demo/demo.js';
import { createApp } from './http/app.js';
import { loadKeys, prepareAccounts } from './keys.js';
import { startLoop } from './payments/loop.js';
import { createWalletPayments } from './payments/wallet.js';
import { requireTestnet } from './stellar/network.js';

await requireTestnet();
await migrate();
const keys = await loadKeys();
await prepareAccounts(keys);
console.log(`Demo pays in test ${config.demo.asset} from ${keys.demo.publicKey()}`);

const loop = startLoop(keys.fee);
const demo = createDemo(keys, { onChange: loop.wake });
const payments = createWalletPayments({ reader: keys.fee.publicKey(), onChange: loop.wake });
await demo.checkMoney();
const web = createApp({ demo, payments }).listen(config.port, () => {
  console.log(`Usance is ready on http://localhost:${config.port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    web.close();
    await loop.stop();
    await pool.end();
    process.exit(0);
  });
}
