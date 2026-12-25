import { getPool } from '../db.js';
import { can } from '../permissions.js';
import { fail, sameOrigin } from './http.js';
import { requireUser } from './requireUser.js';

// Runs `work` only for a signed-in member who may do `action`. Changes must come from our own pages.
export async function guard(request, action, work) {
  if (request.method !== 'GET' && !sameOrigin(request)) return fail(403, 'Request refused');
  try {
    const user = await requireUser(request);
    if (!user) return fail(401, 'Not signed in');
    if (!can(user.role, action)) return fail(403, 'Your role does not allow this');
    return await work(user, getPool());
  } catch (error) {
    if (error.status) return fail(error.status, error.message);
    console.error(`${action} failed:`, error.code ?? error.name);
    return fail(500, 'Something went wrong. Try again.');
  }
}
