import { guard } from '../../../../lib/server/guard.js';
import { json, readBody } from '../../../../lib/server/http.js';
import { previewImport } from '../../../../lib/server/importRecords.js';

export async function POST(request) {
  return guard(request, 'restoreData', async (user, db) => {
    const { files, resolutions } = await readBody(request);
    // The workspace and user come from the session, never from the request.
    return json(await previewImport(db, { workspaceId: user.workspaceId, files, resolutions }), 200);
  });
}
