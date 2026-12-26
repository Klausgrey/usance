import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { config } from './config.js';

// Opening a connection to a hosted database is slow, so keep idle ones for a few minutes.
export const pool = new pg.Pool({ connectionString: config.databaseUrl, idleTimeoutMillis: 4 * 60_000 });
pool.on('error', (error) => console.error('Database connection lost:', error.message));

const FOLDER = new URL('../migrations/', import.meta.url);

/**
 * Runs each new .sql file once, in name order, all in one transaction. The lock lives inside
 * the transaction too, so this also works through a connection pooler such as Neon's.
 */
export async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(724001)');
    await client.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, ran_at timestamptz NOT NULL DEFAULT now())');
    const { rows } = await client.query('SELECT name FROM migrations');
    const done = new Set(rows.map((row) => row.name));
    const files = (await readdir(FOLDER)).filter((name) => name.endsWith('.sql') && !done.has(name)).sort();
    for (const name of files) {
      await client.query(await readFile(new URL(name, FOLDER), 'utf8'));
      await client.query('INSERT INTO migrations (name) VALUES ($1)', [name]);
      console.log(`Database: ran ${name}`);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
