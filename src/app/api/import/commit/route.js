import { guard } from '../../../../lib/server/guard.js';
import { json, readBody } from '../../../../lib/server/http.js';
import { commitImport } from '../../../../lib/server/importRecords.js';

export async function POST(request) {
  return guard(request, 'restoreData', async (user, db) => {
    const { files, resolutions, applyMenu } = await readBody(request);
    // The workspace and user come from the session, never from the request.
    return json(await commitImport(db, { workspaceId: user.workspaceId, userId: user.userId, files, resolutions, applyMenu }), 201);
  });
}
