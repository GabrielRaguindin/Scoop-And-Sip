import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { testDbUrl } from './helpers/testDb.js';
import { freshDb } from './helpers/freshDb.js';
import { createOwner } from '../src/lib/server/accounts.js';
import { createSession } from '../src/lib/server/session.js';
import { createInvite, acceptInvite } from '../src/lib/server/invites.js';

const ORIGIN = 'http://shop.test';
const read = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const file = (name, text = read(name)) => ({ name, text });
const BACKUP = 'scoop-and-sip-backup-2026-12-20-2105.json';
const EARLY = 'scoop-and-sip-2026-12-20.json';

describe.skipIf(!testDbUrl)('import APIs', () => {
  let db, preview, commit, owner, token;
  const person = (email) => ({ email, name: 'Ben', password: 'a long password' });
  const post = (body, t = token, origin = ORIGIN) => new Request(`${ORIGIN}/api/import`, {
    method: 'POST', body: JSON.stringify(body),
    headers: { host: 'shop.test', origin, ...(t && { cookie: `sns_session=${t}` }) },
  });
  const run = async (route, body) => { const res = await route(post(body)); return { status: res.status, ...(await res.json()) }; };
  const count = async (table) => (await db.pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
  const TABLES = ['business_days', 'sales', 'purchase_orders', 'petty_cash', 'import_files', 'menu_overrides'];
  const counts = async () => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await count(t)])));
  const NOTHING = Object.fromEntries(TABLES.map((t) => [t, 0]));
  const stored = async () => (await db.pool.query('SELECT actual_cash_c, snapshot FROM business_days')).rows[0];
  const voidedSales = async () => (await db.pool.query("SELECT count(*)::int AS n FROM sales WHERE status = 'voided'")).rows[0].n;

  beforeAll(async () => {
    db = await freshDb('importapi');
    process.env.DATABASE_URL = db.url;
    ({ POST: preview } = await import('../src/app/api/import/preview/route.js'));
    ({ POST: commit } = await import('../src/app/api/import/commit/route.js'));
  });
  afterAll(async () => {
    const { getPool } = await import('../src/lib/db.js');
    await getPool().end();
    await db.drop();
  });
  beforeEach(async () => {
    await db.pool.query('TRUNCATE users, workspaces CASCADE');
    owner = await createOwner(db.pool, { ...person('owner@x.test'), cafeName: 'Cafe' });
    token = await createSession(db.pool, owner);
  });

  it.each(['cashier', 'shift_lead'])('answers 403 to a %s', async (role) => {
    const invite = await createInvite(db.pool, { workspaceId: owner.workspaceId, createdBy: owner.userId, role });
    const other = await createSession(db.pool, await acceptInvite(db.pool, { token: invite, ...person(`${role}@x.test`) }));
    for (const route of [preview, commit]) expect((await route(post({ files: [file(BACKUP)] }, other))).status).toBe(403);
    expect(await counts()).toEqual(NOTHING);
  });
  it('refuses signed-out and foreign requests', async () => {
    for (const route of [preview, commit]) {
      expect((await route(post({}, null))).status).toBe(401);
      expect((await route(post({}, token, 'https://evil.test'))).status).toBe(403);
    }
  });

  it('previews without writing', async () => {
    const res = await run(preview, { files: [file(BACKUP)] });
    expect(res.status).toBe(200);
    expect(res.days[0]).toMatchObject({ state: 'new', totals: { totalSales: 265, expectedCash: 859, overShort: -9 }, counts: { voided: 1 } });
    expect(res.menu.from).toBe(BACKUP);
    expect(await counts()).toEqual(NOTHING);
  });
  it('commits once; a re-import writes nothing', async () => {
    const body = { files: [file(BACKUP)], applyMenu: true };
    expect((await run(commit, body)).status).toBe(201);
    const first = await counts();
    expect(first).toEqual({ business_days: 1, sales: 3, purchase_orders: 2, petty_cash: 2, import_files: 1, menu_overrides: 2 });
    const again = await run(commit, body);
    expect(again.days[0].state).toBe('imported');
    expect(await counts()).toEqual(first);
    const raw = (await db.pool.query('SELECT raw_text FROM import_files')).rows[0].raw_text;
    expect(raw).toBe(read(BACKUP));
  });
  it('leaves the menu alone unless confirmed', async () => {
    await run(commit, { files: [file(BACKUP)] });
    expect(await count('menu_overrides')).toBe(0);
  });
  it('writes nothing until a conflict is settled', async () => {
    const files = [file(BACKUP), file(EARLY)];
    const res = await run(commit, { files });
    expect(res.status).toBe(409);
    expect(await counts()).toEqual(NOTHING);
    const { key } = (await run(preview, { files })).days[0];
    expect((await run(commit, { files, resolutions: { [key]: { actualCash: 860 } } })).status).toBe(201);
    expect((await stored()).actual_cash_c).toBe('86000');
    expect(await voidedSales()).toBe(1);
  });
  it('adds a later void to an imported day, and asks about a changed value', async () => {
    await run(commit, { files: [file(EARLY)] });
    const res = await run(preview, { files: [file(BACKUP)] });
    expect(res.days[0]).toMatchObject({ state: 'update', conflicts: [{ field: 'actualCash', values: [860, 850] }] });
    const done = await run(commit, { files: [file(BACKUP)], resolutions: { [res.days[0].key]: { actualCash: 850 } } });
    expect(done.status).toBe(201);
    expect(await counts()).toMatchObject({ business_days: 1, sales: 3, import_files: 2 });
    expect(await voidedSales()).toBe(1);
    expect((await stored()).snapshot.sales[2].status).toBe('voided');
  });
  it('never undoes a void with an older copy', async () => {
    await run(commit, { files: [file(BACKUP)] });
    const { days } = await run(preview, { files: [file(EARLY)] });
    await run(commit, { files: [file(EARLY)], resolutions: { [days[0].key]: { actualCash: 850 } } });
    expect(await voidedSales()).toBe(1);
    expect((await stored()).snapshot.sales[2].status).toBe('voided');
  });
  it('rolls everything back when one day cannot be saved', async () => {
    const bad = JSON.parse(read(EARLY));
    Object.assign(bad, { businessDate: '2026-12-21', sales: [], pettyCash: [] });
    bad.purchaseOrders = [{ ...bad.purchaseOrders[0], id: 'PO-BAD', supplier: 'a\u0000b' }]; // Postgres refuses NUL in text
    const res = await run(commit, { files: [file(BACKUP), file('bad.json', JSON.stringify(bad))] });
    expect(res.status).toBe(500);
    expect(await counts()).toEqual(NOTHING);
  });
  it('refuses empty, unreadable-only and oversized requests', async () => {
    expect((await run(commit, {})).status).toBe(400);
    expect((await run(commit, { files: [file('a.json', '{oops')] })).status).toBe(400);
    expect((await run(preview, { files: [file('a.json', ' '.repeat(4 * 1024 * 1024 + 1))] })).status).toBe(413);
  });
});
