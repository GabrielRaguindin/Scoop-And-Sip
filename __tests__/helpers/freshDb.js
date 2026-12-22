import pg from 'pg';
import { migrate } from '../../scripts/migrate.js';
import { testDbUrl } from './testDb.js';

// A throwaway, migrated database so test files cannot disturb each other.
export async function freshDb(label) {
  const name = `sns_${label}_${process.pid}`;
  const admin = async (sql) => {
    const c = new pg.Client({ connectionString: testDbUrl });
    await c.connect();
    try { await c.query(sql); } finally { await c.end(); }
  };
  await admin(`CREATE DATABASE ${name}`);
  const url = Object.assign(new URL(testDbUrl), { pathname: `/${name}` }).href;
  await migrate(url);
  const pool = new pg.Pool({ connectionString: url });
  return { url, pool, async drop() { await pool.end(); await admin(`DROP DATABASE ${name} WITH (FORCE)`); } };
}
