import { getPool } from '../../../../lib/db.js';
import { acceptInvite } from '../../../../lib/server/invites.js';
import { createSession, sessionCookie } from '../../../../lib/server/session.js';
import { clientIp, fail, json, readBody, sameOrigin } from '../../../../lib/server/http.js';
import { hit, refund } from '../../../../lib/server/rateLimit.js';

const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

// Public: the single-use token is what grants access.
export async function POST(request) {
  if (!sameOrigin(request)) return fail(403, 'Request refused');
  const { token, email, name, password } = await readBody(request);
  try {
    const db = getPool();
    const key = `invite:${clientIp(request)}`;
    if (!(await hit(db, key, 20))) return fail(429, 'Too many attempts. Try again in 15 minutes.');
    if (!text(token, 100)) return fail(410, 'This invite link has expired or was already used');
    if (!text(email, 200) || !/^\S+@\S+$/.test(email.trim())) return fail(400, 'Enter a valid email');
    if (!text(name, 100)) return fail(400, 'Enter your name');
    if (typeof password !== 'string' || password.length < 10 || password.length > 200) return fail(400, 'Password must be 10 to 200 characters');
    const ids = await acceptInvite(db, { token, email, name, password });
    const session = await createSession(db, ids);
    await refund(db, key);
    return json({ ok: true }, 201, { 'Set-Cookie': sessionCookie(session) });
  } catch (error) {
    if (error.status) return fail(error.status, error.message);
    if (error.code === '23505') return fail(409, 'That email already has an account');
    console.error('Invite accept failed:', error.code ?? error.name);
    return fail(500, 'Could not join. Try again.');
  }
}
