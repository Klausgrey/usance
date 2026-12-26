// Every setting, read once. .env.example explains each of them.
import { fileURLToPath } from 'node:url';

const { env } = process;

const number = (name, fallback) => {
  const value = Number(env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number`);
  return value;
};

const oneOf = (name, choices) => {
  const value = env[name] || choices[0];
  if (!choices.includes(value)) throw new Error(`${name} must be one of: ${choices.join(', ')}`);
  return value;
};

if (!env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing. Put your Postgres connection string in backend/.env, as shown in .env.example.');
}

if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
  throw new Error('Google sign in needs both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.');
}

const port = number('PORT', 3000);

export const config = {
  port,
  /** Which network address to listen on. Empty means all of them. */
  host: env.HOST || undefined,
  /** Where people open the app. Cookies are https only when this is https. */
  publicUrl: (env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  databaseUrl: env.DATABASE_URL,
  /** How many proxies sit in front of the app, so visitors' real IP addresses are seen. */
  trustProxy: number('TRUST_PROXY', 0),
  keysFile: env.KEYS_FILE || fileURLToPath(new URL('../data/keys.json', import.meta.url)),
  /** Null when there are no Google credentials. The judge demo works without them. */
  google: env.GOOGLE_CLIENT_ID ? { clientId: env.GOOGLE_CLIENT_ID.trim(), clientSecret: env.GOOGLE_CLIENT_SECRET.trim() } : null,
  demo: {
    asset: oneOf('DEMO_ASSET', ['XLM', 'USDC']),
    dailyCap: number('DEMO_DAILY_CAP', 200),
    perVisitor: number('DEMO_PER_VISITOR', 5), // in ten minutes
  },
};
