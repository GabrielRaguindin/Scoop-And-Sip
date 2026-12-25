import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { testDbUrl } from './helpers/testDb.js';
import { freshDb } from './helpers/freshDb.js';
import { createOwner } from '../src/lib/server/accounts.js';
import { createSession, findSession, revokeSession } from '../src/lib/server/session.js';
import { resetPassword } from '../scripts/reset-password.js';

vi.mock('next/server', () => ({ connection: async () => {} })); // needs a live request otherwise

const ORIGIN = 'http://shop.test';
const OWNER = { email: 'Owner@Example.com ', name: 'Ana', cafeName: 'Scoop and Sip', password: 'a long password' };
const post = (path, body, headers = {}) => new Request(ORIGIN + path, {
  method: 'POST', body: JSON.stringify(body),
  headers: { origin: ORIGIN, host: 'shop.test', 'content-type': 'application/json', ...headers },
});
const withCookie = (token) => new Request(`${ORIGIN}/api/me`, { headers: { cookie: `a=1; sns_session=${token}` } });

describe.skipIf(!testDbUrl)('auth', () => {
  let db, signup, login, logout;
  const count = async (table) => (await db.pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
  beforeAll(async () => {
    db = await freshDb('auth');
    process.env.DATABASE_URL = db.url;
    ({ POST: signup } = await import('../src/app/api/auth/signup/route.js'));
    ({ POST: login } = await import('../src/app/api/auth/login/route.js'));
    ({ POST: logout } = await import('../src/app/api/auth/logout/route.js'));
  });
  afterAll(async () => {
    const { getPool } = await import('../src/lib/db.js');
    await getPool().end();
    await db.drop();
  });
  beforeEach(async () => {
    await db.pool.query('TRUNCATE users, workspaces, memberships, sessions, login_attempts CASCADE');
    process.env.SIGNUP_CODE = 'let-me-in';
  });

  const newOwner = () => createOwner(db.pool, OWNER);

  it('creates user, workspace and owner together', async () => {
    const { userId, workspaceId } = await newOwner();
    const { rows } = await db.pool.query('SELECT role, active, email FROM memberships m JOIN users u ON u.id = m.user_id WHERE user_id = $1 AND workspace_id = $2', [userId, workspaceId]);
    expect(rows).toEqual([{ role: 'owner', active: true, email: 'owner@example.com' }]);
  });
  it('rolls back the workspace when the user insert fails', async () => {
    await newOwner();
    await expect(newOwner()).rejects.toMatchObject({ code: '23505' });
    expect(await count('workspaces')).toBe(1);
    expect(await count('users')).toBe(1);
  });

  it('signup needs the right code, and is closed when none is set', async () => {
    expect((await signup(post('/api/auth/signup', { ...OWNER, code: 'wrong' }))).status).toBe(403);
    delete process.env.SIGNUP_CODE;
    expect((await signup(post('/api/auth/signup', { ...OWNER, code: '' }))).status).toBe(403);
    expect(await count('users')).toBe(0);
  });
  it('signup validates input and sets a locked-down cookie', async () => {
    expect((await signup(post('/api/auth/signup', { ...OWNER, password: 'short', code: 'let-me-in' }))).status).toBe(400);
    const res = await signup(post('/api/auth/signup', { ...OWNER, code: 'let-me-in' }));
    expect(res.status).toBe(201);
    expect(res.headers.get('set-cookie')).toMatch(/^sns_session=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/);
    expect((await signup(post('/api/auth/signup', { ...OWNER, code: 'let-me-in' }))).status).toBe(409);
  });
  it.each([['another site', { origin: 'https://evil.test' }], ['no origin', { origin: '' }]])('refuses a POST from %s', async (_, headers) => {
    for (const route of [signup, login, logout]) expect((await route(post('/x', {}, headers))).status).toBe(403);
  });
  it('gives the same answer for a wrong password and an unknown email', async () => {
    await newOwner();
    const a = await login(post('/api/auth/login', { email: OWNER.email, password: 'nope' }));
    const b = await login(post('/api/auth/login', { email: 'no@one.test', password: 'nope' }));
    expect([a.status, b.status]).toEqual([401, 401]);
    expect(await a.json()).toEqual(await b.json());
  });
  it('limits failed logins, then blocks even the right password', async () => {
    await newOwner();
    const attempt = (password) => login(post('/api/auth/login', { email: OWNER.email, password }));
    for (let i = 0; i < 5; i++) expect((await attempt('nope')).status).toBe(401);
    expect((await attempt(OWNER.password)).status).toBe(429);
  });
  it('a successful login clears earlier failures', async () => {
    await newOwner();
    const attempt = (password) => login(post('/api/auth/login', { email: OWNER.email, password }));
    for (let i = 0; i < 4; i++) await attempt('nope');
    expect((await attempt(OWNER.password)).status).toBe(200);
    expect((await attempt('nope')).status).toBe(401);
  });
  it('logout revokes the session and clears the cookie', async () => {
    const token = await createSession(db.pool, await newOwner());
    const res = await logout(post('/api/auth/logout', {}, { cookie: `sns_session=${token}` }));
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
    expect(await findSession(db.pool, token)).toBeNull();
  });
  it('/api/me returns the member, and 401 for a forged cookie', async () => {
    const { GET } = await import('../src/app/api/me/route.js');
    const token = await createSession(db.pool, await newOwner());
    const ok = await GET(withCookie(token));
    expect(await ok.json()).toEqual({ userId: expect.any(String), name: 'Ana', email: 'owner@example.com', role: 'owner', workspaceName: 'Scoop and Sip' });
    expect((await GET(withCookie('forged'))).status).toBe(401);
  });
  it('password recovery changes the password and ends sessions', async () => {
    const token = await createSession(db.pool, await newOwner());
    await resetPassword(db.url, OWNER.email, 'a brand new password');
    expect(await findSession(db.pool, token)).toBeNull();
    expect((await login(post('/api/auth/login', { email: OWNER.email, password: 'a brand new password' }))).status).toBe(200);
    await expect(resetPassword(db.url, 'no@one.test', 'a brand new password')).rejects.toThrow('No owner');
  });
});
