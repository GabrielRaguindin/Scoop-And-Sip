import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { testDbUrl } from './helpers/testDb.js';
import { freshDb } from './helpers/freshDb.js';
import { createOwner } from '../src/lib/server/accounts.js';
import { createSession, findSession } from '../src/lib/server/session.js';
import { createInvite, acceptInvite } from '../src/lib/server/invites.js';
import { listStaff, updateMember } from '../src/lib/server/staff.js';

const person = (email) => ({ email, name: 'Ben', password: 'a long password' });

describe.skipIf(!testDbUrl)('invites and staff', () => {
  let db, owner;
  beforeAll(async () => { db = await freshDb('staff'); });
  afterAll(() => db.drop());
  beforeEach(async () => {
    await db.pool.query('TRUNCATE users, workspaces CASCADE');
    owner = await createOwner(db.pool, { ...person('owner@x.test'), cafeName: 'Cafe' });
  });

  const invite = (role = 'cashier', by = owner) => createInvite(db.pool, { workspaceId: by.workspaceId, createdBy: by.userId, role });
  const join = async (email, role) => acceptInvite(db.pool, { token: await invite(role), ...person(email) });
  const change = (member, changes) => updateMember(db.pool, { workspaceId: owner.workspaceId, userId: member.userId, ...changes });

  it('stores only a hash and joins with the invited role', async () => {
    const token = await invite('shift_lead');
    const { rows } = await db.pool.query('SELECT token_hash FROM invites');
    expect(rows[0].token_hash).not.toBe(token);
    await acceptInvite(db.pool, { token, ...person(' Ben@X.test ') });
    expect(await listStaff(db.pool, owner.workspaceId)).toMatchObject([
      { email: 'owner@x.test', role: 'owner', active: true },
      { email: 'ben@x.test', role: 'shift_lead', active: true },
    ]);
  });
  it('rejects a used invite', async () => {
    const token = await invite();
    await acceptInvite(db.pool, { token, ...person('a@x.test') });
    await expect(acceptInvite(db.pool, { token, ...person('b@x.test') })).rejects.toMatchObject({ status: 410 });
  });
  it('lets only one of two simultaneous accepts through', async () => {
    const token = await invite();
    const results = await Promise.allSettled(['a@x.test', 'b@x.test'].map((e) => acceptInvite(db.pool, { token, ...person(e) })));
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });
  it('rejects an expired or unknown invite', async () => {
    const token = await invite();
    await db.pool.query("UPDATE invites SET expires_at = now() - interval '1 second'");
    for (const t of [token, 'forged']) await expect(acceptInvite(db.pool, { token: t, ...person('a@x.test') })).rejects.toMatchObject({ status: 410 });
  });
  it('keeps the invite usable when the email is taken', async () => {
    const token = await invite();
    await expect(acceptInvite(db.pool, { token, ...person('owner@x.test') })).rejects.toMatchObject({ code: '23505' });
    await expect(acceptInvite(db.pool, { token, ...person('new@x.test') })).resolves.toBeTruthy();
  });
  it('rejects an invite whose sender is no longer an active owner', async () => {
    const second = await join('two@x.test', 'owner');
    const token = await invite('cashier', second);
    await change(second, { active: false });
    await expect(acceptInvite(db.pool, { token, ...person('a@x.test') })).rejects.toMatchObject({ status: 410 });
  });
  it('rejects an unknown role', async () => {
    await expect(invite('admin')).rejects.toMatchObject({ status: 400 });
    await expect(change(owner, { role: 'admin' })).rejects.toMatchObject({ status: 400 });
  });
  it('revokes sessions on deactivation', async () => {
    const ben = await join('ben@x.test', 'cashier');
    const token = await createSession(db.pool, ben);
    await change(ben, { active: false });
    expect(await findSession(db.pool, token)).toBeNull();
    await change(ben, { active: true });
    expect(await findSession(db.pool, token)).toBeNull();
  });
  it.each([['demoting', { role: 'cashier' }], ['deactivating', { active: false }]])('blocks %s the last owner', async (_, changes) => {
    await expect(change(owner, changes)).rejects.toMatchObject({ status: 409 });
    expect(await listStaff(db.pool, owner.workspaceId)).toMatchObject([{ role: 'owner', active: true }]);
  });
  it('keeps one owner when two demote each other at once', async () => {
    const second = await join('two@x.test', 'owner');
    const results = await Promise.allSettled([change(owner, { role: 'cashier' }), change(second, { role: 'cashier' })]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });
  it('cannot touch another workspace', async () => {
    const other = await createOwner(db.pool, { ...person('other@x.test'), cafeName: 'Other' });
    await expect(change(other, { active: false })).rejects.toMatchObject({ status: 404 });
  });
});
