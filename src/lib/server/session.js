import { createHash, randomBytes } from 'node:crypto';

export const COOKIE = 'sns_session';
const MAX_AGE = 14 * 24 * 60 * 60; // seconds

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// An empty token clears the cookie.
export const sessionCookie = (token) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${token ? MAX_AGE : 0}`;

export function readToken(request) {
  const pair = (request.headers.get('cookie') ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1) || null;
}

export async function createSession(db, { userId, workspaceId }) {
  const token = randomBytes(32).toString('base64url');
  await db.query(
    'INSERT INTO sessions (token_hash, user_id, workspace_id, expires_at) VALUES ($1, $2, $3, now() + make_interval(secs => $4))',
    [hashToken(token), userId, workspaceId, MAX_AGE],
  );
  return token;
}

// null when unknown, expired, revoked or the member is deactivated.
export async function findSession(db, token) {
  if (!token) return null;
  const { rows } = await db.query(
    `SELECT u.id AS "userId", u.email, u.name, w.id AS "workspaceId", w.name AS "workspaceName", m.role
       FROM sessions s
       JOIN memberships m ON m.user_id = s.user_id AND m.workspace_id = s.workspace_id
       JOIN users u ON u.id = s.user_id
       JOIN workspaces w ON w.id = s.workspace_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND m.active`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function revokeSession(db, token) {
  if (token) await db.query('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [hashToken(token)]);
}
