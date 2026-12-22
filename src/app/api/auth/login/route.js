import { getPool } from '../../../../lib/db.js';
import { normalizeEmail } from '../../../../lib/server/accounts.js';
import { hashPassword, verifyPassword } from '../../../../lib/server/password.js';
import { createSession, sessionCookie } from '../../../../lib/server/session.js';
import { clientIp, fail, json, readBody, sameOrigin } from '../../../../lib/server/http.js';
import { clear, hit, refund } from '../../../../lib/server/rateLimit.js';

let dummy; // checked for unknown emails, so both failures take about as long

export async function POST(request) {
  if (!sameOrigin(request)) return fail(403, 'Request refused');
  const body = await readBody(request);
  const email = normalizeEmail(body.email).slice(0, 200);
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  try {
    const db = getPool();
    const ip = clientIp(request);
    const userKey = `login:${email}|${ip}`;
    const ipKey = `login-ip:${ip}`;
    if (!(await hit(db, ipKey, 20)) || !(await hit(db, userKey, 5))) return fail(429, 'Too many attempts. Try again in 15 minutes.');
    const { rows } = await db.query(
      `SELECT u.id AS "userId", u.password_hash AS hash, m.workspace_id AS "workspaceId"
         FROM users u JOIN memberships m ON m.user_id = u.id AND m.active
        WHERE u.email = $1 ORDER BY m.created_at LIMIT 1`,
      [email],
    );
    const user = rows[0];
    dummy ??= await hashPassword('no such user');
    const matches = await verifyPassword(password, user?.hash ?? dummy);
    if (!user || !matches) return fail(401, 'Email or password is incorrect');
    const token = await createSession(db, user);
    await clear(db, userKey);
    await refund(db, ipKey);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token) });
  } catch (error) {
    console.error('Login failed:', error.code ?? error.name);
    return fail(500, 'Login failed. Try again.');
  }
}
