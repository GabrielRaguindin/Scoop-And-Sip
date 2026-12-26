// Reads V1 backup files and works out what an import would do. Server only; writes nothing.
import { createHash } from 'node:crypto';
import { importJSON } from './storage.js';
import { summarizeDay, isActive } from './calculations.js';

export const MAX_FILE_BYTES = 1024 * 1024;
const LISTS = ['sales', 'purchaseOrders', 'pettyCash'];
const HEADER = ['businessDate', 'shift', 'preparedBy', 'openingFund', 'actualCash'];

// V1's own restore checks, run against a throwaway store.
function checkWithV1(text) {
  const memory = new Map();
  return importJSON(text, { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) });
}

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const isTime = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

// Extra rules the database needs, beyond what V1 checked.
function problem(day) {
  if (!isDate(day.businessDate)) return 'the business date is not valid';
  const ids = new Set();
  for (const list of LISTS) {
    for (const r of day[list]) {
      if (typeof r.id !== 'string' || !r.id || !isTime(r.timestamp)) return 'a record has no ID or time';
      if (ids.has(r.id)) return `record ID ${r.id} appears twice`;
      ids.add(r.id);
      if (r.status === 'voided' && !isTime(r.voidedAt)) return 'a void has no valid time';
    }
  }
  if (day.purchaseOrders.some((p) => !['Ordered', 'Received', 'voided'].includes(p.status))) return 'a purchase order has an unknown status';
  return null;
}

export function parseFile({ name, text }) {
  const fail = (error) => ({ name, error });
  if (Buffer.byteLength(text) > MAX_FILE_BYTES) return fail('The file is too large (limit 1 MB)');
  if (/\.csv$/i.test(name)) return fail('CSV files cannot be imported. Restore it in V1, use Export JSON, then import that file.');
  const json = text.replace(/^\uFEFF/, '');
  let day;
  try { day = checkWithV1(json); } catch (e) { return fail(e.message); }
  const bad = problem(day);
  if (bad) return fail(`Invalid backup: ${bad}`);
  const times = LISTS.flatMap((l) => day[l].flatMap((r) => [r.timestamp, r.voidedAt])).filter(Boolean).map((t) => Date.parse(t));
  return {
    name, text, day,
    menuOverrides: JSON.parse(json).menuOverrides ?? null,
    sha256: createHash('sha256').update(text).digest('hex'),
    latest: Math.max(Date.parse(day.businessDate), ...times),
  };
}

// Oldest first. On a tie the reset backup is the later file, because V1 writes it when the day ends.
const byAge = (a, b) => a.latest - b.latest || !!a.menuOverrides - !!b.menuOverrides;

// Files that share any record ID are copies of the same day.
function group(files) {
  let groups = [];
  for (const file of files) {
    const ids = new Set(LISTS.flatMap((l) => file.day[l].map((r) => r.id)));
    const same = groups.filter((g) => [...ids].some((id) => g.ids.has(id)));
    groups = groups.filter((g) => !same.includes(g));
    groups.push({ ids: new Set([...ids, ...same.flatMap((g) => [...g.ids])]), files: [...same.flatMap((g) => g.files), file] });
  }
  return groups;
}

const blank = (v) => v === null || v === '' || v === undefined;

function mergeDay({ ids, files }, resolutions) {
  files.sort(byAge);
  const key = [...ids].sort()[0] ?? files[0].sha256;
  const header = {};
  const conflicts = [];
  for (const field of HEADER) {
    const values = [...new Set(files.map((f) => f.day[field]).filter((v) => !blank(v)))];
    const chosen = resolutions[key]?.[field];
    header[field] = values.includes(chosen) ? chosen : values.at(-1) ?? files.at(-1).day[field];
    if (values.length > 1 && !values.includes(chosen)) conflicts.push({ field, values });
  }
  const lists = Object.fromEntries(LISTS.map((list) => {
    const records = new Map();
    for (const file of files) {
      for (const r of file.day[list]) {
        if (records.get(r.id)?.status !== 'voided' || r.status === 'voided') records.set(r.id, r); // a void is never undone
      }
    }
    return [list, [...records.values()].sort((a, b) => a.timestamp.localeCompare(b.timestamp))];
  }));
  const all = LISTS.flatMap((l) => lists[l]);
  return {
    key, header, ...lists, conflicts,
    files: files.map((f) => f.name),
    totals: summarizeDay({ ...header, ...lists }),
    counts: { ...Object.fromEntries(LISTS.map((l) => [l, lists[l].length])), voided: all.filter((r) => !isActive(r)).length },
  };
}

export function planImport(input, resolutions = {}) {
  const parsed = input.map(parseFile);
  const files = [...new Map(parsed.filter((f) => !f.error).map((f) => [f.sha256, f])).values()];
  const newest = files.filter((f) => f.menuOverrides && Object.keys(f.menuOverrides).length).sort(byAge).at(-1);
  return {
    files,
    days: group(files).map((g) => mergeDay(g, resolutions)).sort((a, b) => a.header.businessDate.localeCompare(b.header.businessDate)),
    menu: newest ? { from: newest.name, overrides: newest.menuOverrides } : null,
    rejected: parsed.filter((f) => f.error).map(({ name, error }) => ({ name, error })),
  };
}

export const cents = (n) => (blank(n) ? null : Math.round(Number(n) * 100));

const common = (r) => ({
  client_txn_id: r.id, display_id: r.id, created_at: r.timestamp,
  void_reason: r.voidReason ?? null, voided_at: r.voidedAt ?? null,
  created_by: r.createdBy ?? null, voided_by: r.voidedBy ?? null,
});

const item = ({ unitPrice, addOns = [], ...rest }) => ({
  ...rest, unitPriceC: cents(unitPrice), addOns: addOns.map(({ price, ...a }) => ({ ...a, priceC: cents(price) })),
});

// Database columns for one merged day.
export function toRows({ header, sales, purchaseOrders, pettyCash }) {
  return {
    day: {
      business_date: header.businessDate, shift: header.shift ?? '', prepared_by: header.preparedBy ?? '',
      opening_fund_c: cents(header.openingFund), actual_cash_c: cents(header.actualCash),
    },
    sales: sales.map((s) => ({
      ...common(s), status: s.status === 'voided' ? 'voided' : null, payment_method: s.paymentMethod,
      items: s.items.map(item), note: s.note ?? '', cash_tendered_c: cents(s.cashTendered), change_due_c: cents(s.changeDue),
    })),
    purchaseOrders: purchaseOrders.map((p) => ({
      ...common(p), status: p.status, previous_status: p.previousStatus ?? null, supplier: String(p.supplier ?? ''),
      item: String(p.item ?? ''), qty: p.qty, unit_cost_c: cents(p.unitCost), payment_source: String(p.paymentSource ?? ''),
    })),
    pettyCash: pettyCash.map((e) => ({
      ...common(e), status: e.status === 'voided' ? 'voided' : null, type: e.type,
      amount_c: cents(e.amount), reason: String(e.reason ?? ''), staff: String(e.staff ?? ''),
    })),
  };
}
