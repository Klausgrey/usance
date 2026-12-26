import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from '../config.js';
import { toPublic } from '../payments/store.js';
import { Problem } from '../problem.js';

const PAGES = fileURLToPath(new URL('../../../frontend/dist/', import.meta.url));
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The API under /api, and the built front end for everything else. */
export function createApp({ demo }) {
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
    res.json({ network: 'testnet', google: false, demo: await demo.status() });
  });
  api.get('/me', () => { throw new Problem('signed_out', { status: 401 }); });

  api.post('/demo', async (req, res) => res.status(201).json(toPublic(await demo.start(req.ip))));
  api.get('/demo/:id', async (req, res) => res.json(toPublic(await demo.find(req.params.id))));
  api.post('/demo/:id/approve', async (req, res) => res.json(toPublic(await demo.approve(req.params.id))));

  api.use(() => { throw new Problem('not_found', { status: 404 }); });
  api.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof Problem) return res.status(error.status).json({ error: { code: error.code, ...error.details } });
    if (error.type?.startsWith('entity.')) return res.status(400).json({ error: { code: 'bad_request' } });
    console.error(`${req.method} ${req.originalUrl}:`, error);
    return res.status(500).json({ error: { code: 'server' } });
  });
  app.use('/api', api);

  app.use(express.static(PAGES, { maxAge: '1h' }));
  app.get('/{*page}', (req, res) => res.sendFile('index.html', { root: PAGES })); // screens are drawn in the browser
  return app;
}
