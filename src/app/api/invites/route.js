import { guard } from '../../../lib/server/guard.js';
import { json, readBody } from '../../../lib/server/http.js';
import { createInvite, INVITE_HOURS } from '../../../lib/server/invites.js';

export async function POST(request) {
  return guard(request, 'manageStaff', async (user, db) => {
    const { role } = await readBody(request);
    const token = await createInvite(db, { workspaceId: user.workspaceId, createdBy: user.userId, role });
    return json({ path: `/invite/${token}`, hours: INVITE_HOURS }, 201);
  });
}
