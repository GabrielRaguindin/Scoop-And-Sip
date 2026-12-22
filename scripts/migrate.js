import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const DIR = fileURLToPath(new URL('../db/migrations/', import.meta.url));
const LOCK = 727001; // one migration run at a time

export async function migrate(url, dir = DIR) {
  if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK]); // released on disconnect
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const pending = (await readdir(dir)).filter((f) => f.endsWith('.sql') && !done.has(f)).sort();
    for (const file of pending) {
      await client.query('BEGIN');
      try {
        await client.query(await readFile(join(dir, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`${file}: ${error.message}`, { cause: error });
      }
    }
    return pending;
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  migrate(process.env.DATABASE_URL_UNPOOLED).then(
    (applied) => console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Already up to date'),
    (error) => { console.error(`Migration failed: ${error.message}`); process.exitCode = 1; },
  );
}
