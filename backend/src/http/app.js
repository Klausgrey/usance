import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from '../config.js';
import { fundWallet, prepareUsdc, submitUsdc } from '../payments/ready.js';
import { Problem } from '../problem.js';
import { endSession, requireUser } from '../users/session.js';
import { UUID } from '../uuid.js';
import { googleRoutes } from './google.js';
import { addPerson, describe, removePerson, removeWallet, saveLimit, saveWallet } from '../users/store.js';

const PAGES = fileURLToPath(new URL('../../../frontend/dist/', import.meta.url));

/** The API under /api, and the built front end for everything else. */
export function createApp({ demo, payments, signIn }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "frame-ancestors 'none'",
    });
    next();
  });

  const api = express.Router();
  api.use(express.json({ limit: '50kb' }));
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.param('id', (req, res, next, id) => next(UUID.test(id) ? undefined : new Problem('not_found', { status: 404 })));

  api.get('/health', (req, res) => res.json({ ok: true }));
  api.get('/config', async (req, res) => {
    res.json({ network: 'testnet', google: Boolean(signIn), demo: await demo.status() });
  });

  api.post('/demo', async (req, res) => res.status(201).json(await demo.start(req.ip, req.body)));
  api.get('/demo/calendar', async (req, res) => res.json(await demo.calendar(req.query)));
  api.get('/demo/:id', async (req, res) => res.json(await demo.get(req.params.id)));
  api.post('/demo/:id/approve', async (req, res) => res.json(await demo.approve(req.params.id)));
  api.post('/demo/:id/cancel', async (req, res) => res.json(await demo.cancel(req.params.id)));
  api.post('/demo/:id/early', async (req, res) => res.json(await demo.attempt(req.params.id, 'early')));
  api.post('/demo/:id/again', async (req, res) => res.json(await demo.attempt(req.params.id, 'again')));

  if (signIn) googleRoutes(api, signIn);
  api.post('/auth/logout', async (req, res) => {
    await endSession(req, res);
    res.status(204).end();
  });

  // Everything below belongs to the signed in user.
  const me = async (req, res) => res.json(await describe(req.user.id));
  api.get('/me', requireUser, me);
  api.put('/me/wallet', requireUser, async (req, res) => { await saveWallet(req.user.id, req.body?.address); await me(req, res); });
  api.delete('/me/wallet', requireUser, async (req, res) => { await removeWallet(req.user.id); await me(req, res); });
  api.post('/me/wallet/fund', requireUser, async (req, res) => { await fundWallet(req.user); res.status(204).end(); });
  api.post('/me/wallet/usdc/prepare', requireUser, async (req, res) => res.json(await prepareUsdc(req.user)));
  api.post('/me/wallet/usdc/submit', requireUser, async (req, res) => { await submitUsdc(req.user, req.body?.signedXdr); res.status(204).end(); });
  api.put('/me/limit', requireUser, async (req, res) => { await saveLimit(req.user.id, req.body?.amount); await me(req, res); });
  api.post('/people', requireUser, async (req, res) => { await addPerson(req.user.id, req.body ?? {}); payments.peopleChanged(req.user); await me(req, res); });
  api.delete('/people/:id', requireUser, async (req, res) => { await removePerson(req.user.id, req.params.id); payments.peopleChanged(req.user); await me(req, res); });

  api.get('/calendar', requireUser, async (req, res) => res.json(await payments.calendar(req.user, req.query)));
  api.post('/payments', requireUser, async (req, res) => res.status(201).json(await payments.add(req.user, req.body ?? {})));
  api.delete('/payments/:id', requireUser, async (req, res) => { await payments.remove(req.user, req.params.id); res.status(204).end(); });
  api.post('/payments/:id/approve/prepare', requireUser, async (req, res) => res.json(await payments.prepareApprove(req.user, req.params.id)));
  api.post('/payments/:id/approve/submit', requireUser, async (req, res) => res.json(await payments.submitApprove(req.user, req.params.id, req.body?.signedXdr)));
  api.post('/payments/:id/cancel/prepare', requireUser, async (req, res) => res.json(await payments.prepareCancel(req.user, req.params.id)));
  api.post('/payments/:id/cancel/submit', requireUser, async (req, res) => res.json(await payments.submitCancel(req.user, req.params.id, req.body?.signedXdr)));

  api.use(() => { throw new Problem('not_found', { status: 404 }); });
  api.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof Problem) return res.status(error.status).json({ error: { code: error.code, ...error.details } });
    if (error.type?.startsWith('entity.')) return res.status(400).json({ error: { code: 'bad_request' } });
    console.error(`${req.method} ${req.originalUrl}:`, error);
    return res.status(500).json({ error: { code: 'server' } });
  });
  app.use('/api', api);

  app.use(express.static(PAGES, { maxAge: '1h', extensions: ['html'] }));
  app.get('/{*page}', (req, res) => res.sendFile('index.html', { root: PAGES })); // screens are drawn in the browser
  return app;
}
