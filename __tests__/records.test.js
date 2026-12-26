import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { testDbUrl } from './helpers/testDb.js';
import { freshDb } from './helpers/freshDb.js';
import { summarizeDay } from '../src/lib/calculations.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

describe('V1 fixtures', () => {
  it('has known totals for the reset backup', () =>
    expect(summarizeDay(fixture('scoop-and-sip-backup-2026-12-20-2105.json'))).toMatchObject({
      split: { Cash: 89, GCash: 176, Maya: 0, Card: 0 }, totalSales: 265, expectedCash: 859, overShort: -9,
    }));
  it('has an earlier export of the same day, before the void', () => {
    const early = fixture('scoop-and-sip-2026-12-20.json');
    expect(early.menuOverrides).toBeUndefined();
    expect(early.sales[2].status).toBeUndefined();
    expect(early.actualCash).not.toBe(fixture('scoop-and-sip-backup-2026-12-20-2105.json').actualCash);
  });
});

describe.skipIf(!testDbUrl)('004 records schema', () => {
  let db, ws, day;
  const id = async (sql, args) => (await db.pool.query(sql, args)).rows[0].id;
  const newWorkspace = () => id("INSERT INTO workspaces (name) VALUES ('Cafe') RETURNING id");
  const sale = (over = {}) => {
    const row = { workspace_id: ws, day_id: day, client_txn_id: 'TXN-1', display_id: 'TXN-1', created_at: new Date(), payment_method: 'Cash', items: '[]', ...over };
    const cols = Object.keys(row);
    return db.pool.query(`INSERT INTO sales (${cols}) VALUES (${cols.map((_, i) => `$${i + 1}`)})`, Object.values(row));
  };
  beforeAll(async () => { db = await freshDb('records'); });
  afterAll(() => db.drop());
  beforeEach(async () => {
    await db.pool.query('TRUNCATE workspaces CASCADE');
    ws = await newWorkspace();
    day = await id("INSERT INTO business_days (workspace_id, business_date, opening_fund_c) VALUES ($1, '2026-12-20', 100000) RETURNING id", [ws]);
  });

  it('stores one record per client id in a workspace', async () => {
    await sale();
    await expect(sale()).rejects.toMatchObject({ code: '23505' });
  });
  it('requires a reason and time on a void', async () => {
    await expect(sale({ status: 'voided' })).rejects.toMatchObject({ code: '23514' });
    await expect(sale({ status: 'voided', void_reason: 'x', voided_at: new Date() })).resolves.toBeTruthy();
  });
  it('cannot attach a record to another workspace’s day', async () =>
    expect(sale({ workspace_id: await newWorkspace() })).rejects.toMatchObject({ code: '23503' }));
  it('keeps decimal PO quantities', async () => {
    await db.pool.query(
      "INSERT INTO purchase_orders (workspace_id, day_id, client_txn_id, display_id, created_at, status, supplier, item, qty, unit_cost_c, payment_source) VALUES ($1, $2, 'PO-1', 'PO-1', now(), 'Ordered', 'S', 'I', 2.5, 101, 'Drawer Cash')",
      [ws, day],
    );
    expect((await db.pool.query('SELECT qty FROM purchase_orders')).rows[0].qty).toBe('2.5');
  });
  it('keeps one copy of each imported file', async () => {
    const add = () => db.pool.query("INSERT INTO import_files (workspace_id, sha256, filename, raw_text) VALUES ($1, 'abc', 'a.json', '{}')", [ws]);
    await add();
    await expect(add()).rejects.toMatchObject({ code: '23505' });
  });
  it('removes records with their workspace', async () => {
    await sale();
    await db.pool.query('DELETE FROM workspaces WHERE id = $1', [ws]);
    expect((await db.pool.query('SELECT count(*)::int AS n FROM sales')).rows[0].n).toBe(0);
  });
});
