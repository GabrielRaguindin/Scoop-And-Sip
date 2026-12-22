import { tx } from '../db.js';
import { hashPassword } from './password.js';

export const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase();

// Workspace, user and owner membership are created together or not at all.
export async function createOwner(pool, { email, name, cafeName, password }) {
  const passwordHash = await hashPassword(password);
  return tx(async (c) => {
    const id = async (sql, args) => (await c.query(sql, args)).rows[0].id;
    const workspaceId = await id('INSERT INTO workspaces (name) VALUES ($1) RETURNING id', [cafeName.trim()]);
    const userId = await id('INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id', [normalizeEmail(email), name.trim(), passwordHash]);
    await c.query("INSERT INTO memberships (user_id, workspace_id, role) VALUES ($1, $2, 'owner')", [userId, workspaceId]);
    return { userId, workspaceId };
  }, pool);
}
