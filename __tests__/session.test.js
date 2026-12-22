import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { testDbUrl } from './helpers/testDb.js';
import { freshDb } from './helpers/freshDb.js';
import { createSession, findSession, revokeSession, sessionCookie } from '../src/lib/server/session.js';
import { requireUser } from '../src/lib/server/requireUser.js';

const withCookie = (token) => new Request('http://shop.test/api/me', { headers: { cookie: `a=1; sns_session=${token}` } });

describe('sessionCookie', () => {
  it('is HttpOnly, Secure and SameSite=Lax', () =>
    expect(sessionCookie('abc')).toMatch(/^sns_session=abc; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/));
  it('clears with Max-Age=0', () => expect(sessionCookie('')).toMatch(/Max-Age=0$/));
});

describe.skipIf(!testDbUrl)('sessions', () => {
  let db, ids;
  beforeAll(async () => { db = await freshDb('session'); });
  afterAll(() => db.drop());
  beforeEach(async () => {
    await db.pool.query('TRUNCATE users, workspaces CASCADE');
    const one = async (sql, args) => (await db.pool.query(sql, args)).rows[0].id;
    ids = {
      workspaceId: await one("INSERT INTO workspaces (name) VALUES ('Scoop and Sip') RETURNING id"),
      userId: await one("INSERT INTO users (email, name, password_hash) VALUES ('owner@example.com', 'Ana', 'x') RETURNING id"),
    };
    await db.pool.query("INSERT INTO memberships (user_id, workspace_id, role) VALUES ($1, $2, 'owner')", [ids.userId, ids.workspaceId]);
  });

  it('accepts a live session and stores only its hash', async () => {
    const token = await createSession(db.pool, ids);
    expect(await requireUser(withCookie(token), db.pool)).toMatchObject({ email: 'owner@example.com', role: 'owner', workspaceName: 'Scoop and Sip' });
    const { rows } = await db.pool.query('SELECT token_hash FROM sessions');
    expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it.each([
    ['expired session', "UPDATE sessions SET expires_at = now() - interval '1 second'"],
    ['revoked session', 'UPDATE sessions SET revoked_at = now()'],
    ['deactivated member', 'UPDATE memberships SET active = false'],
  ])('rejects an %s', async (_, sql) => {
    const token = await createSession(db.pool, ids);
    await db.pool.query(sql);
    expect(await findSession(db.pool, token)).toBeNull();
  });
  it('rejects forged and missing cookies, and revokes on request', async () => {
    const token = await createSession(db.pool, ids);
    expect(await requireUser(withCookie('forged'), db.pool)).toBeNull();
    expect(await requireUser(new Request('http://shop.test'), db.pool)).toBeNull();
    await revokeSession(db.pool, token);
    expect(await requireUser(withCookie(token), db.pool)).toBeNull();
  });
});
