import { tx } from '../db.js';
import { ROLES } from '../permissions.js';
import { refuse } from './errors.js';

export async function listStaff(db, workspaceId) {
  const { rows } = await db.query(
    `SELECT u.id AS "userId", u.name, u.email, m.role, m.active
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.workspace_id = $1 ORDER BY m.created_at`,
    [workspaceId],
  );
  return rows;
}

// Changes a role or active state. A workspace always keeps one active owner.
export async function updateMember(pool, { workspaceId, userId, role, active }) {
  if (role !== undefined && !ROLES.includes(role)) throw refuse(400, 'Choose a valid role');
  if (active !== undefined && typeof active !== 'boolean') throw refuse(400, 'Invalid status');
  return tx(async (c) => {
    // Locking the owners makes simultaneous changes wait for each other.
    const { rows: owners } = await c.query(
      "SELECT user_id FROM memberships WHERE workspace_id = $1 AND role = 'owner' AND active ORDER BY user_id FOR UPDATE",
      [workspaceId],
    );
    const { rows: [member] } = await c.query('SELECT role, active FROM memberships WHERE workspace_id = $1 AND user_id = $2 FOR UPDATE', [workspaceId, userId]);
    if (!member) throw refuse(404, 'Staff member not found');
    const next = { role: role ?? member.role, active: active ?? member.active };
    const losesOwner = member.role === 'owner' && member.active && (next.role !== 'owner' || !next.active);
    if (losesOwner && owners.length <= 1) throw refuse(409, 'The cafe needs at least one owner');
    await c.query('UPDATE memberships SET role = $3, active = $4 WHERE workspace_id = $1 AND user_id = $2', [workspaceId, userId, next.role, next.active]);
    if (!next.active) await c.query('UPDATE sessions SET revoked_at = now() WHERE workspace_id = $1 AND user_id = $2 AND revoked_at IS NULL', [workspaceId, userId]);
    return { userId, ...next };
  }, pool);
}
