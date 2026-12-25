import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { testDbUrl } from './helpers/testDb.js';
import { freshDb } from './helpers/freshDb.js';
import { createOwner } from '../src/lib/server/accounts.js';
import { createSession, findSession } from '../src/lib/server/session.js';
import { createInvite, acceptInvite } from '../src/lib/server/invites.js';

vi.mock('next/server', () => ({ connection: async () => {} })); // needs a live request otherwise

const ORIGIN = 'http://shop.test';
const request = (method, { token, body, origin = ORIGIN } = {}) => new Request(`${ORIGIN}/api/x`, {
  method,
  headers: { host: 'shop.test', origin, ...(token && { cookie: `sns_session=${token}` }) },
  ...(body && { body: JSON.stringify(body) }),
});
const person = (email) => ({ email, name: 'Ben', password: 'a long password' });

describe.skipIf(!testDbUrl)('staff and invite APIs', () => {
  let db, staff, invites, accept, owner, members, tokens;
  beforeAll(async () => {
    db = await freshDb('staffapi');
    process.env.DATABASE_URL = db.url;
    staff = await import('../src/app/api/staff/route.js');
    invites = await import('../src/app/api/invites/route.js');
    accept = await import('../src/app/api/invites/accept/route.js');
  });
  afterAll(async () => {
    const { getPool } = await import('../src/lib/db.js');
    await getPool().end();
    await db.drop();
  });
  beforeEach(async () => {
    await db.pool.query('TRUNCATE users, workspaces, login_attempts CASCADE');
    owner = await createOwner(db.pool, { ...person('owner@x.test'), cafeName: 'Cafe' });
    members = { owner };
    for (const role of ['shift_lead', 'cashier']) {
      const token = await createInvite(db.pool, { workspaceId: owner.workspaceId, createdBy: owner.userId, role });
      members[role] = await acceptInvite(db.pool, { token, ...person(`${role}@x.test`) });
    }
    tokens = {};
    for (const [role, ids] of Object.entries(members)) tokens[role] = await createSession(db.pool, ids);
  });

  const calls = () => [
    ['GET staff', (o) => staff.GET(request('GET', o))],
    ['PATCH staff', (o) => staff.PATCH(request('PATCH', { body: { userId: members.cashier.userId, role: 'owner' }, ...o }))],
    ['POST invites', (o) => invites.POST(request('POST', { body: { role: 'cashier' }, ...o }))],
  ];

  it.each(['shift_lead', 'cashier'])('answers 403 to a %s', async (role) => {
    for (const [name, call] of calls()) expect((await call({ token: tokens[role] })).status, name).toBe(403);
  });
  it('answers 401 when signed out', async () => {
    for (const [name, call] of calls()) expect((await call({})).status, name).toBe(401);
  });
  it('refuses a foreign origin on every change, even from the owner', async () => {
    const origin = 'https://evil.test';
    for (const [name, call] of calls().slice(1)) expect((await call({ token: tokens.owner, origin })).status, name).toBe(403);
    expect((await accept.POST(request('POST', { body: {}, origin }))).status).toBe(403);
  });

  it('lists staff for the owner without password hashes', async () => {
    const res = await staff.GET(request('GET', { token: tokens.owner }));
    const body = await res.json();
    expect(body.staff.map((s) => s.role)).toEqual(['owner', 'shift_lead', 'cashier']);
    expect(JSON.stringify(body)).not.toContain('scrypt');
  });
  it('invites, accepts once and signs the new member in', async () => {
    const created = await invites.POST(request('POST', { token: tokens.owner, body: { role: 'cashier' } }));
    expect(created.status).toBe(201);
    const { path } = await created.json();
    expect(path).toMatch(/^\/invite\/[\w-]{43}$/);
    const body = { token: path.split('/')[2], ...person('new@x.test') };
    const joined = await accept.POST(request('POST', { body }));
    expect(joined.status).toBe(201);
    const session = joined.headers.get('set-cookie').match(/sns_session=([\w-]+)/)[1];
    expect(await findSession(db.pool, session)).toMatchObject({ role: 'cashier', email: 'new@x.test' });
    expect((await accept.POST(request('POST', { body: { ...body, email: 'other@x.test' } }))).status).toBe(410);
  });
  it.each([
    ['bad email', { email: 'nope' }, 400],
    ['short password', { password: 'short' }, 400],
    ['blank name', { name: ' ' }, 400],
    ['taken email', { email: 'owner@x.test' }, 409],
  ])('rejects an accept with a %s', async (_, bad, status) => {
    const token = await createInvite(db.pool, { workspaceId: owner.workspaceId, createdBy: owner.userId, role: 'cashier' });
    expect((await accept.POST(request('POST', { body: { token, ...person('new@x.test'), ...bad } }))).status).toBe(status);
  });
  it('deactivating ends the member’s session', async () => {
    const res = await staff.PATCH(request('PATCH', { token: tokens.owner, body: { userId: members.cashier.userId, active: false } }));
    expect(res.status).toBe(200);
    expect(await findSession(db.pool, tokens.cashier)).toBeNull();
  });
  it('answers 409 for the last owner and 404 for a bad id', async () => {
    const patch = (body) => staff.PATCH(request('PATCH', { token: tokens.owner, body }));
    expect((await patch({ userId: owner.userId, role: 'cashier' })).status).toBe(409);
    expect((await patch({ userId: 'not-an-id', active: false })).status).toBe(404);
  });
});
