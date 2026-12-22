import { createHash, timingSafeEqual } from 'node:crypto';
import { getPool } from '../../../../lib/db.js';
import { createOwner, normalizeEmail } from '../../../../lib/server/accounts.js';
import { createSession, sessionCookie } from '../../../../lib/server/session.js';
import { clientIp, fail, json, readBody, sameOrigin } from '../../../../lib/server/http.js';
import { hit, refund } from '../../../../lib/server/rateLimit.js';

const digest = (s) => createHash('sha256').update(String(s ?? '')).digest();
const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

export async function POST(request) {
  if (!sameOrigin(request)) return fail(403, 'Request refused');
  const body = await readBody(request);
  try {
    const db = getPool();
    const key = `signup:${clientIp(request)}`;
    if (!(await hit(db, key, 20))) return fail(429, 'Too many attempts. Try again in 15 minutes.');
    const code = process.env.SIGNUP_CODE; // unset means signup is closed
    if (!code || !timingSafeEqual(digest(body.code), digest(code))) return fail(403, 'Signup code is incorrect');
    const { email, name, cafeName, password } = body;
    if (!text(email, 200) || !/^\S+@\S+$/.test(email.trim())) return fail(400, 'Enter a valid email');
    if (!text(name, 100) || !text(cafeName, 100)) return fail(400, 'Enter your name and cafe name');
    if (typeof password !== 'string' || password.length < 10 || password.length > 200) return fail(400, 'Password must be 10 to 200 characters');
    const ids = await createOwner(db, { email: normalizeEmail(email), name, cafeName, password });
    const token = await createSession(db, ids);
    await refund(db, key);
    return json({ ok: true }, 201, { 'Set-Cookie': sessionCookie(token) });
  } catch (error) {
    if (error.code === '23505') return fail(409, 'That email already has an account');
    console.error('Signup failed:', error.code ?? error.name);
    return fail(500, 'Signup failed. Try again.');
  }
}
