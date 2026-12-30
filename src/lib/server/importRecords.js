import { tx } from '../db.js';
import { planImport, toRows, cents } from '../importV1.js';
import { summarizeDay, isActive } from '../calculations.js';
import { refuse } from './errors.js';

const TABLES = { sales: 'sales', purchaseOrders: 'purchase_orders', pettyCash: 'petty_cash' };
const LISTS = Object.keys(TABLES);
const HEADER = ['businessDate', 'shift', 'preparedBy', 'openingFund', 'actualCash'];
const MAX_TOTAL_BYTES = 4 * 1024 * 1024; // Vercel refuses larger requests anyway
const blank = (v) => v === null || v === '' || v === undefined;
// A later copy may move a record forward (received, voided) but never back.
const rank = (r) => (r.status === 'voided' ? 2 : r.status === 'Received' ? 1 : 0);

export function checkFiles(files) {
  if (!Array.isArray(files) || !files.length || files.length > 100 || !files.every((f) => typeof f?.name === 'string' && typeof f.text === 'string')) {
    throw refuse(400, 'Choose at least one backup file');
  }
  if (files.reduce((n, f) => n + Buffer.byteLength(f.text), 0) > MAX_TOTAL_BYTES) throw refuse(413, 'Too much at once. Import fewer files (4 MB limit).');
}

// Combines what the files say with what is already stored. Reads only.
async function resolve(db, workspaceId, files, resolutions) {
  const plan = planImport(files, resolutions);
  const { rows } = await db.query('SELECT sha256 FROM import_files WHERE workspace_id = $1', [workspaceId]);
  const seen = new Set(rows.map((r) => r.sha256));
  const days = [];
  for (const day of plan.days) {
    const mine = plan.files.filter((f) => day.files.includes(f.name));
    const ids = LISTS.flatMap((l) => day[l].map((r) => r.id));
    const { rows: [old] } = await db.query(
      `SELECT id, snapshot FROM business_days WHERE workspace_id = $1 AND id IN (
         SELECT day_id FROM sales WHERE workspace_id = $1 AND client_txn_id = ANY($2)
         UNION SELECT day_id FROM purchase_orders WHERE workspace_id = $1 AND client_txn_id = ANY($2)
         UNION SELECT day_id FROM petty_cash WHERE workspace_id = $1 AND client_txn_id = ANY($2)) LIMIT 1`,
      [workspaceId, ids],
    );
    const header = { ...day.header };
    const lists = Object.fromEntries(LISTS.map((l) => [l, day[l]]));
    let conflicts = day.conflicts;
    const done = mine.every((f) => seen.has(f.sha256));
    if (done) conflicts = [];
    else if (old) {
      conflicts = [];
      for (const field of HEADER) {
        const incoming = day.conflicts.find((c) => c.field === field)?.values ?? [day.header[field]];
        const values = [...new Set([old.snapshot[field], ...incoming].filter((v) => !blank(v)))];
        const chosen = resolutions[day.key]?.[field];
        header[field] = values.includes(chosen) ? chosen : values[0] ?? day.header[field];
        if (values.length > 1 && !values.includes(chosen)) conflicts.push({ field, values });
      }
      for (const list of LISTS) {
        const records = new Map(old.snapshot[list].map((r) => [r.id, r]));
        for (const r of day[list]) if (!records.has(r.id) || rank(r) > rank(records.get(r.id))) records.set(r.id, r);
        lists[list] = [...records.values()].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      }
    }
    const all = LISTS.flatMap((l) => lists[l]);
    days.push({
      key: day.key, files: day.files, state: done ? 'imported' : old ? 'update' : 'new', dayId: old?.id,
      conflicts, snapshot: { ...header, ...lists },
      totals: summarizeDay({ ...header, ...lists }),
      counts: { ...Object.fromEntries(LISTS.map((l) => [l, lists[l].length])), voided: all.filter((r) => !isActive(r)).length },
    });
  }
  return { plan, days };
}

const report = ({ plan, days }) => ({
  days: days.map(({ snapshot, dayId, ...d }) => ({ ...d, header: Object.fromEntries(HEADER.map((f) => [f, snapshot[f]])) })),
  menu: plan.menu && { from: plan.menu.from, items: Object.keys(plan.menu.overrides).length },
  rejected: plan.rejected,
});

export async function previewImport(db, { workspaceId, files, resolutions = {} }) {
  checkFiles(files);
  return report(await resolve(db, workspaceId, files, resolutions));
}

const value = (v) => (v && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v);

async function saveRecord(c, table, row) {
  const columns = Object.keys(row);
  await c.query(
    `INSERT INTO ${table} AS t (${columns}) VALUES (${columns.map((_, i) => `$${i + 1}`)})
     ON CONFLICT (workspace_id, client_txn_id) DO UPDATE
       SET status = excluded.status, void_reason = excluded.void_reason, voided_at = excluded.voided_at, voided_by = excluded.voided_by
     WHERE t.status IS DISTINCT FROM excluded.status`,
    Object.values(row).map(value),
  );
}

async function saveDay(c, workspaceId, day) {
  const rows = toRows({ header: day.snapshot, ...day.snapshot });
  const header = [rows.day.business_date, rows.day.shift, rows.day.prepared_by, rows.day.opening_fund_c, cents(day.snapshot.actualCash), JSON.stringify(day.snapshot)];
  let dayId = day.dayId;
  if (dayId) {
    await c.query('UPDATE business_days SET business_date = $3, shift = $4, prepared_by = $5, opening_fund_c = $6, actual_cash_c = $7, snapshot = $8 WHERE id = $1 AND workspace_id = $2', [dayId, workspaceId, ...header]);
  } else {
    ({ rows: [{ id: dayId }] } = await c.query('INSERT INTO business_days (workspace_id, business_date, shift, prepared_by, opening_fund_c, actual_cash_c, snapshot) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id', [workspaceId, ...header]));
  }
  for (const list of LISTS) {
    for (const row of rows[list]) await saveRecord(c, TABLES[list], { workspace_id: workspaceId, day_id: dayId, ...row });
  }
}

// Everything is saved, or nothing is.
export async function commitImport(pool, { workspaceId, userId, files, resolutions = {}, applyMenu }) {
  checkFiles(files);
  return tx(async (c) => {
    await c.query('SELECT id FROM workspaces WHERE id = $1 FOR UPDATE', [workspaceId]); // one import at a time
    const result = await resolve(c, workspaceId, files, resolutions);
    if (!result.plan.files.length) throw refuse(400, 'None of those files could be read');
    if (result.days.some((d) => d.conflicts.length)) throw refuse(409, 'Choose which values to keep, then import again');
    for (const day of result.days) if (day.state !== 'imported') await saveDay(c, workspaceId, day);
    for (const f of result.plan.files) {
      await c.query('INSERT INTO import_files (workspace_id, sha256, filename, raw_text, imported_by) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING', [workspaceId, f.sha256, f.name, f.text, userId]);
    }
    if (applyMenu === true && result.plan.menu) {
      for (const [itemId, o] of Object.entries(result.plan.menu.overrides)) {
        const prices = Object.fromEntries(Object.entries(o.prices ?? {}).map(([size, p]) => [size, cents(p)]));
        await c.query(
          `INSERT INTO menu_overrides AS m (workspace_id, item_id, prices, sold_out) VALUES ($1, $2, $3, $4)
           ON CONFLICT (workspace_id, item_id) DO UPDATE SET prices = excluded.prices, sold_out = excluded.sold_out, updated_at = now()
           WHERE (m.prices, m.sold_out) IS DISTINCT FROM (excluded.prices, excluded.sold_out)`,
          [workspaceId, itemId, JSON.stringify(prices), !!o.soldOut],
        );
      }
    }
    return report(result);
  }, pool);
}
