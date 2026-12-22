import { getPool } from '../../../../lib/db.js';
import { readToken, revokeSession, sessionCookie } from '../../../../lib/server/session.js';
import { fail, json, sameOrigin } from '../../../../lib/server/http.js';

export async function POST(request) {
  if (!sameOrigin(request)) return fail(403, 'Request refused');
  try {
    await revokeSession(getPool(), readToken(request));
  } catch (error) {
    console.error('Logout failed:', error.code ?? error.name);
    return fail(500, 'Logout failed. Try again.'); // keep the cookie, so it can be retried
  }
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('') });
}
