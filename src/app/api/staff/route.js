import { connection } from 'next/server';
import { guard } from '../../../lib/server/guard.js';
import { json, readBody } from '../../../lib/server/http.js';
import { refuse } from '../../../lib/server/errors.js';
import { listStaff, updateMember } from '../../../lib/server/staff.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function GET(request) {
  await connection(); // never prerender a per-user answer
  return guard(request, 'manageStaff', async (user, db) => json({ staff: await listStaff(db, user.workspaceId), you: user.userId }));
}

export async function PATCH(request) {
  return guard(request, 'manageStaff', async (user, db) => {
    const { userId, role, active } = await readBody(request);
    if (!UUID.test(userId)) throw refuse(404, 'Staff member not found');
    // The workspace comes from the session, never from the request.
    return json({ member: await updateMember(db, { workspaceId: user.workspaceId, userId, role, active }) });
  });
}
