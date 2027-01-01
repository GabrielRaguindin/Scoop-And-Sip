import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { testDbUrl } from './helpers/testDb.js';
import { freshDb } from './helpers/freshDb.js';
import { createOwner } from '../src/lib/server/accounts.js';
import { createSession } from '../src/lib/server/session.js';
import { createInvite, acceptInvite } from '../src/lib/server/invites.js';
import { commitImport } from '../src/lib/server/importRecords.js';

vi.mock('next/server', () => ({ connection: async () => {} })); // needs a live request otherwise

const person = (email) => ({ email, name: 'Ben', password: 'a long password' });
const get = (token, query = '') => new Request(`http://shop.test/api/history${query}`, { headers: token ? { cookie: `sns_session=${token}` } : {} });
const NAME = 'scoop-and-sip-backup-2026-12-20-2105.json';

describe.skipIf(!testDbUrl)('history API', () => {
  let db, GET, owner, other, cashier;
  beforeAll(async () => {
    db = await freshDb('history');
    process.env.DATABASE_URL = db.url;
    ({ GET } = await import('../src/app/api/history/route.js'));
    const a = await createOwner(db.pool, { ...person('a@x.test'), cafeName: 'A' });
    const b = await createOwner(db.pool, { ...person('b@x.test'), cafeName: 'B' });
    owner = await createSession(db.pool, a);
    other = await createSession(db.pool, b);
    const invite = await createInvite(db.pool, { workspaceId: a.workspaceId, createdBy: a.userId, role: 'cashier' });
    cashier = await createSession(db.pool, await acceptInvite(db.pool, { token: invite, ...person('c@x.test') }));
    const text = readFileSync(new URL(`./fixtures/${NAME}`, import.meta.url), 'utf8');
    await commitImport(db.pool, { workspaceId: a.workspaceId, userId: a.userId, files: [{ name: NAME, text }] });
  });
  afterAll(async () => {
    const { getPool } = await import('../src/lib/db.js');
    await getPool().end();
    await db.drop();
  });

  it('lists and reopens the owner’s days', async () => {
    const { days } = await (await GET(get(owner))).json();
    expect(days).toEqual([expect.objectContaining({ date: '2026-12-20', totalSales: 265, overShort: -9 })]);
    const { day } = await (await GET(get(owner, `?id=${days[0].id}`))).json();
    expect(day.sales).toHaveLength(3);
  });
  it('refuses staff and signed-out visitors', async () => {
    expect((await GET(get(cashier))).status).toBe(403);
    expect((await GET(get(null))).status).toBe(401);
  });
  it('never shows another cafe’s day', async () => {
    const { days } = await (await GET(get(owner))).json();
    expect((await (await GET(get(other))).json()).days).toEqual([]);
    expect((await GET(get(other, `?id=${days[0].id}`))).status).toBe(404);
    expect((await GET(get(owner, '?id=nope'))).status).toBe(404);
  });
});
