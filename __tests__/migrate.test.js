import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import pg from 'pg';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate } from '../scripts/migrate.js';
import { testDbUrl } from './helpers/testDb.js';

async function run(url, sql) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try { return (await client.query(sql)).rows; } finally { await client.end(); }
}

describe.skipIf(!testDbUrl)('migrate()', () => {
  const name = `sns_migrate_${process.pid}`;
  let url;
  beforeEach(async () => {
    await run(testDbUrl, `CREATE DATABASE ${name}`);
    url = Object.assign(new URL(testDbUrl), { pathname: `/${name}` }).href;
  });
  afterEach(() => run(testDbUrl, `DROP DATABASE ${name} WITH (FORCE)`));

  it('creates workspaces with the Manila default', async () => {
    expect(await migrate(url)).toEqual(['001_init.sql', '002_auth.sql', '003_invites.sql', '004_records.sql']);
    const [row] = await run(url, "INSERT INTO workspaces (name) VALUES ('Scoop and Sip') RETURNING *");
    expect(row).toMatchObject({ name: 'Scoop and Sip', timezone: 'Asia/Manila' });
    expect(row.id).toBeTruthy();
    expect(row.created_at).toBeInstanceOf(Date);
  });
  it('is safe to run twice and keeps data', async () => {
    await migrate(url);
    await run(url, "INSERT INTO workspaces (name) VALUES ('Kept')");
    expect(await migrate(url)).toEqual([]);
    expect(await run(url, 'SELECT name FROM workspaces')).toEqual([{ name: 'Kept' }]);
  });
  it('applies once when two runs overlap', async () => {
    const results = await Promise.all([migrate(url), migrate(url)]);
    expect(results.flat()).toEqual(['001_init.sql', '002_auth.sql', '003_invites.sql', '004_records.sql']);
  });
  it('leaves nothing behind from a failing file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mig-'));
    await writeFile(join(dir, '001_bad.sql'), 'CREATE TABLE half (n int); SELECT nope;');
    await expect(migrate(url, dir)).rejects.toThrow('nope');
    expect(await run(url, "SELECT to_regclass('half') AS t")).toEqual([{ t: null }]);
    expect(await run(url, 'SELECT * FROM schema_migrations')).toEqual([]);
    await rm(dir, { recursive: true });
  });
  it('requires a connection string', async () =>
    expect(migrate(undefined)).rejects.toThrow('DATABASE_URL_UNPOOLED'));
});
