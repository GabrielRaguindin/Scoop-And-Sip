import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

let pool; // created on first use, so `next build` needs no database

export function getPool() {
  if (pool) return pool;
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL, // Neon pooled endpoint
    max: 3,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 10000,
  });
  pool.on('error', (e) => console.error('Idle database client error', e.code ?? e.name));
  attachDatabasePool(pool); // closes idle clients before a Vercel function suspends
  return pool;
}

export async function tx(work, db = getPool()) {
  const client = await db.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((e) => { broken = e; });
    throw error;
  } finally {
    client.release(broken); // a client that cannot roll back is discarded
  }
}
