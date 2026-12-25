import { connection } from 'next/server';
import { requireUser } from '../../../lib/server/requireUser.js';
import { fail, json } from '../../../lib/server/http.js';

export async function GET(request) {
  await connection(); // never prerender a per-user answer
  try {
    const user = await requireUser(request);
    if (!user) return fail(401, 'Not signed in');
    const { userId, name, email, role, workspaceName } = user;
    return json({ userId, name, email, role, workspaceName });
  } catch (error) {
    console.error('Session check failed:', error.code ?? error.name);
    return fail(503, 'Cannot check your session');
  }
}
