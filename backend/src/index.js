// Starts everything in one process: database, keys, web server and payment loop.
import { createCalendarSync } from './calendar/sync.js';
import { config } from './config.js';
import { migrate, pool } from './db.js';
import { createDemo } from './demo/demo.js';
import { createGoogleCalendar } from './google/calendar.js';
import { createTokenBox } from './google/token.js';
import { createApp } from './http/app.js';
import { loadKeys, prepareAccounts } from './keys.js';
import { startLoop } from './payments/loop.js';
import { createWalletPayments } from './payments/wallet.js';
import { requireTestnet } from './stellar/network.js';

await requireTestnet();
await migrate();
const { keys, tokenKey } = await loadKeys();
await prepareAccounts(keys);
console.log(`Demo pays in test ${config.demo.asset} from ${keys.demo.publicKey()}`);

const signIn = config.google && createSignIn();
if (!signIn) console.log('Google sign in is off, because GOOGLE_CLIENT_ID is not set');
const sync = signIn?.sync ?? null;

const loop = startLoop(keys.fee, sync);
const demo = createDemo(keys, { onChange: loop.wake });
const payments = createWalletPayments({ reader: keys.fee.publicKey(), sync, onChange: loop.wake });
await demo.checkMoney();
const stopShowcase = demo.startShowcase();
const web = createApp({ demo, payments, signIn }).listen(config.port, config.host, () => {
  console.log(`Usance is ready on ${config.publicUrl}`);
});

function createSignIn() {
  const tokenBox = createTokenBox(tokenKey);
  const google = createGoogleCalendar(tokenBox);
  return { tokenBox, google, sync: createCalendarSync(google) };
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    web.close();
    await stopShowcase();
    await loop.stop();
    await pool.end();
    process.exit(0);
  });
}
