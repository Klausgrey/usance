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

const port = number('PORT', 3000);

export const config = {
  port,
  /** Where people open the app. Cookies are https only when this is https. */
  publicUrl: (env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  databaseUrl: env.DATABASE_URL,
  /** How many proxies sit in front of the app, so visitors' real IP addresses are seen. */
  trustProxy: number('TRUST_PROXY', 0),
  keysFile: env.KEYS_FILE || fileURLToPath(new URL('../data/keys.json', import.meta.url)),
  demo: {
    asset: oneOf('DEMO_ASSET', ['XLM', 'USDC']),
    dailyCap: number('DEMO_DAILY_CAP', 200),
    perVisitor: number('DEMO_PER_VISITOR', 5), // in ten minutes
  },
};
