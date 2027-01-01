import { connection } from 'next/server';
import { guard } from '../../../lib/server/guard.js';
import { json } from '../../../lib/server/http.js';
import { refuse } from '../../../lib/server/errors.js';
import { summarizeDay } from '../../../lib/calculations.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function GET(request) {
  await connection(); // never prerender a per-user answer
  return guard(request, 'restoreData', async (user, db) => {
    const id = new URL(request.url).searchParams.get('id');
    if (id !== null) {
      const { rows } = UUID.test(id) ? await db.query('SELECT snapshot FROM business_days WHERE id = $1 AND workspace_id = $2', [id, user.workspaceId]) : { rows: [] };
      if (!rows[0]) throw refuse(404, 'Day not found');
      return json({ day: rows[0].snapshot });
    }
    const { rows } = await db.query('SELECT id, snapshot FROM business_days WHERE workspace_id = $1 ORDER BY business_date DESC, shift', [user.workspaceId]);
    return json({
      days: rows.map(({ id: dayId, snapshot }) => {
        const { totalSales, overShort } = summarizeDay(snapshot);
        return { id: dayId, date: snapshot.businessDate, shift: snapshot.shift, preparedBy: snapshot.preparedBy, totalSales, overShort };
      }),
    });
  });
}
