import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { tx } from '../src/lib/db.js';
import { testDbUrl } from './helpers/testDb.js';

describe.skipIf(!testDbUrl)('tx()', () => {
  let pool;
  const count = async () => (await pool.query('SELECT count(*)::int AS n FROM tx_probe')).rows[0].n;
  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: testDbUrl, max: 1 }); // max 1: a leaked client hangs the next query
    await pool.query('DROP TABLE IF EXISTS tx_probe; CREATE TABLE tx_probe (n int)');
  });
  afterAll(async () => {
    await pool.query('DROP TABLE tx_probe');
    await pool.end();
  });

  it('commits and returns the result', async () => {
    const out = await tx(async (c) => { await c.query('INSERT INTO tx_probe VALUES (1)'); return 'ok'; }, pool);
    expect(out).toBe('ok');
    expect(await count()).toBe(1);
  });
  it('rolls back when the callback throws, and frees the client', async () => {
    await expect(tx(async (c) => { await c.query('INSERT INTO tx_probe VALUES (2)'); throw new Error('boom'); }, pool))
      .rejects.toThrow('boom');
    expect(await count()).toBe(1);
  });
  it('rolls back when a statement fails', async () => {
    await expect(tx(async (c) => { await c.query('INSERT INTO tx_probe VALUES (3)'); await c.query('SELECT nope'); }, pool))
      .rejects.toThrow('nope');
    expect(await count()).toBe(1);
  });
});
