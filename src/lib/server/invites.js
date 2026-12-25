import { createHash, randomBytes } from 'node:crypto';
import { tx } from '../db.js';
import { ROLES } from '../permissions.js';
import { normalizeEmail } from './accounts.js';
import { refuse } from './errors.js';
import { hashPassword } from './password.js';

export const INVITE_HOURS = 48;
const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex');

// Returns the token for the link. Only its hash is stored, so it cannot be shown again.
export async function createInvite(db, { workspaceId, createdBy, role }) {
  if (!ROLES.includes(role)) throw refuse(400, 'Choose a valid role');
  const token = randomBytes(32).toString('base64url');
  await db.query(
    'INSERT INTO invites (token_hash, workspace_id, role, created_by, expires_at) VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5))',
    [hashToken(token), workspaceId, role, createdBy, INVITE_HOURS],
  );
  return token;
}

// The invite is claimed in the same transaction, so a failed sign-up leaves it unused.
export async function acceptInvite(pool, { token, email, name, password }) {
  const passwordHash = await hashPassword(password);
  return tx(async (c) => {
    const { rows: [invite] } = await c.query(
      `UPDATE invites i SET used_at = now()
        WHERE i.token_hash = $1 AND i.used_at IS NULL AND i.expires_at > now()
          AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = i.created_by AND m.workspace_id = i.workspace_id AND m.role = 'owner' AND m.active)
        RETURNING i.workspace_id AS "workspaceId", i.role`,
      [hashToken(token)],
    );
    if (!invite) throw refuse(410, 'This invite link has expired or was already used');
    const { rows: [user] } = await c.query('INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id', [normalizeEmail(email), name.trim(), passwordHash]);
    await c.query('INSERT INTO memberships (user_id, workspace_id, role) VALUES ($1, $2, $3)', [user.id, invite.workspaceId, invite.role]);
    return { userId: user.id, workspaceId: invite.workspaceId };
  }, pool);
}
