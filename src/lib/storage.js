import { MENU_SEED } from './menuSeed.js';
import { changeDue, saleTotal } from './calculations.js';
import { assertAllowed, stamp } from './currentUser.js';
// localStorage caveats: data lives in one browser on one device. Clearing site data
// erases it, and Incognito discards it on close. Export the PDF/JSON before reset.
export const STORAGE_KEY = 'scoopAndSip:activeDay';
const PREFIX = { sales: 'TXN', purchaseOrders: 'PO', pettyCash: 'PC' };
const LISTS = Object.keys(PREFIX);

// Returns null on the server or when the browser blocks storage.
function browserStore() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const emptyDay = () => ({
  version: 1, businessDate: localDate(), preparedBy: '', shift: '',
  openingFund: 0, actualCash: null, sales: [], purchaseOrders: [], pettyCash: [],
});

const isDay = (d) => d?.version === 1 && LISTS.every((k) => Array.isArray(d[k]));

const num = (n) => Number.isFinite(n) && n >= 0;
const hasValidRecords = (d) =>
  typeof d.businessDate === 'string' && Number.isFinite(d.openingFund) && (d.actualCash === null || Number.isFinite(d.actualCash)) &&
  LISTS.every((k) => d[k].every((r) => r && (r.status !== 'voided' || (r.voidReason && r.voidedAt)))) &&
  d.sales.every((s) => [s?.cashTendered, s?.changeDue].every((n) => n === undefined || num(n))) &&
  d.sales.every((s) => ['Cash', 'GCash', 'Maya', 'Card'].includes(s?.paymentMethod) && Array.isArray(s.items) &&
    s.items.every((i) => num(i?.qty) && num(i.unitPrice) && (i.addOns ?? []).every((a) => num(a?.price)))) &&
  d.purchaseOrders.every((p) => num(p?.qty) && num(p.unitCost)) &&
  d.pettyCash.every((e) => ['in', 'out'].includes(e?.type) && num(e.amount));

// Never returns an empty day over unreadable data: it throws, so nothing gets overwritten.
export function loadDay(store = browserStore()) {
  if (!store) return emptyDay();
  let raw = null;
  try {
    raw = store.getItem(STORAGE_KEY);
    if (raw === null) return emptyDay();
    const day = JSON.parse(raw);
    if (isDay(day) && hasValidRecords(day)) return day;
  } catch { /* reported below */ }
  try { if (raw !== null) store.setItem(`${STORAGE_KEY}:corrupt`, raw); } catch { /* original stays in place */ }
  throw Object.assign(new Error('Stored data is damaged or unreadable'), { name: 'CorruptDataError', raw });
}

export function saveDay(day, store = browserStore()) {
  try {
    if (!store) return false;
    store.setItem(STORAGE_KEY, JSON.stringify(day));
    return true;
  } catch { return false; }
}

export function addRecord(list, data, store = browserStore()) {
  if (!LISTS.includes(list)) throw new Error(`Unknown list: ${list}`);
  const day = loadDay(store);
  const now = new Date();
  const record = {
    ...data,
    id: `${PREFIX[list]}-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`.replace(/-(.*)/, (m) => m.toUpperCase()),
    timestamp: now.toISOString(),
    ...stamp('createdBy', store),
  };
  if (list === 'sales' && record.paymentMethod === 'Cash' && record.cashTendered !== undefined) {
    record.changeDue = changeDue(saleTotal(record), record.cashTendered);
    if (record.changeDue === null) throw new Error('Cash tendered is less than the total');
  }
  day[list].push(record);
  if (!hasValidRecords(day)) throw new Error('Invalid record');
  if (!saveDay(day, store)) throw new Error('Record not saved: storage is full or blocked');
  return record;
}

export function updateRecord(list, id, changes, store = browserStore()) {
  const day = loadDay(store);
  const record = day[list]?.find((r) => r.id === id);
  if (!record) throw new Error('Record not found');
  if (record.status === 'voided') throw new Error('This entry is voided');
  Object.assign(record, changes, { id });
  if (!saveDay(day, store)) throw new Error('Change not saved: storage is full or blocked');
  return record;
}

const HEADER = ['businessDate', 'preparedBy', 'shift', 'openingFund', 'actualCash'];

export function updateDay(changes, store = browserStore()) {
  const day = loadDay(store);
  for (const key of HEADER) if (key in changes) day[key] = changes[key];
  if (!saveDay(day, store)) throw new Error('Change not saved: storage is full or blocked');
  return day;
}

// Removes the day, so the next one gets its own date.
export function resetDay({ confirm } = {}, store = browserStore()) {
  if (confirm !== true || !store) return false;
  try { store.removeItem(STORAGE_KEY); return true; } catch { return false; }
}

export function voidRecord(list, id, reason, store = browserStore()) {
  assertAllowed('void', store);
  const voidReason = String(reason ?? '').trim();
  if (!voidReason) throw new Error('A void reason is required');
  const previousStatus = loadDay(store)[list]?.find((r) => r.id === id)?.status ?? null;
  return updateRecord(list, id, { status: 'voided', previousStatus, voidReason, voidedAt: new Date().toISOString(), ...stamp('voidedBy', store) }, store);
}

// Unfinished POS order, kept apart from completed sales.
export const DRAFT_KEY = 'scoopAndSip:posDraft';
export const emptyDraft = () => ({ cart: [], payment: '', note: '' });

export function loadDraft(store = browserStore()) {
  let raw = null;
  try {
    raw = store?.getItem(DRAFT_KEY) ?? null;
    if (raw === null) return emptyDraft();
    const d = JSON.parse(raw);
    if (Array.isArray(d.cart) && d.cart.every((l) => l && l.qty > 0 && Number.isFinite(l.unitPrice))) return d;
  } catch { /* reported below */ }
  try { if (raw !== null) store.setItem(`${DRAFT_KEY}:corrupt`, raw); } catch { /* storage full */ }
  return { ...emptyDraft(), damaged: true };
}

export function saveDraft(draft, store = browserStore()) {
  try { store.setItem(DRAFT_KEY, JSON.stringify(draft)); return true; } catch { return false; }
}

export function clearDraft(store = browserStore()) {
  try { store.removeItem(DRAFT_KEY); } catch { /* storage blocked */ }
}

export const exportJSON = (day) => JSON.stringify(day, null, 2);

export function importJSON(json, store = browserStore()) {
  assertAllowed('restoreData', store);
  let day;
  try { day = JSON.parse(json); } catch { throw new Error('Invalid backup: not JSON'); }
  const { menuOverrides, ...records } = day ?? {};
  day = records;
  if (!isDay(day) || !hasValidRecords(day) || (menuOverrides && !validOverrides(menuOverrides))) throw new Error('Invalid backup: wrong format');
  if (menuOverrides) writeOverrides(menuOverrides, store);
  if (!saveDay(day, store)) throw new Error('Backup not restored: storage is full or blocked');
  return day;
}

function cell(value) {
  let text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (typeof value === 'string' && /^[=+\-@]/.test(text)) text = `'${text}`; // spreadsheet formula guard
  return `"${text.replace(/"/g, '""')}"`;
}

// Readable columns for spreadsheets. Restore reads only `list` and `data`.
export function exportCSV(day) {
  const columns = ['list', 'id', 'timestamp', 'type', 'paymentMethod', 'paymentSource', 'status', 'supplier', 'item', 'qty', 'unitCost', 'amount', 'reason', 'staff', 'data'];
  const { sales, purchaseOrders, pettyCash, ...header } = day;
  const rows = [['day', header], ...LISTS.flatMap((list) => day[list].map((r) => [list, r]))];
  return [columns.join(','), ...rows.map(([list, r]) =>
    columns.map((c) => cell(c === 'list' ? list : c === 'data' ? r : r[c])).join(','))].join('\r\n');
}

function parseCSV(text) {
  const rows = [[]];
  for (const [, quoted, plain, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^,\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1).push(quoted !== undefined ? quoted.replace(/""/g, '"') : plain);
    if (end !== ',') rows.push([]);
  }
  return rows.filter((r) => r.join('') !== '');
}

export function importCSV(csv, store = browserStore()) {
  let day;
  try {
    const [columns, ...rows] = parseCSV(csv.replace(/^\uFEFF/, ''));
    const at = (name) => columns.indexOf(name);
    for (const row of rows) {
      const list = row[at('list')];
      const data = JSON.parse(row[at('data')]);
      if (list === 'day') day = { ...data, sales: [], purchaseOrders: [], pettyCash: [] };
      else day[list].push(data);
    }
  } catch { throw new Error('Invalid backup: wrong CSV format'); }
  return importJSON(JSON.stringify(day ?? {}), store);
}

// Menu changes are stored as overrides on top of MENU_SEED.
export const MENU_KEY = 'scoopAndSip:menu';
const BACKUP_KEY = 'scoopAndSip:lastBackup';

const validPrice = (n) => Number.isFinite(n) && n > 0;
const validOverrides = (o) => !!o && typeof o === 'object' && !Array.isArray(o) &&
  Object.values(o).every((v) => v && Object.values(v.prices ?? {}).every(validPrice));

function readOverrides(store) {
  let raw = null;
  try {
    raw = store?.getItem(MENU_KEY) ?? null;
    if (raw === null) return { overrides: {}, damaged: false };
    const overrides = JSON.parse(raw);
    if (validOverrides(overrides)) return { overrides, damaged: false };
  } catch { /* reported below */ }
  try { if (raw !== null) store.setItem(`${MENU_KEY}:corrupt`, raw); } catch { /* storage full */ }
  return { overrides: {}, damaged: true };
}

function writeOverrides(overrides, store) {
  try { store.setItem(MENU_KEY, JSON.stringify(overrides)); }
  catch { throw new Error('Menu not saved: storage is full or blocked'); }
}

export function loadMenu(store = browserStore()) {
  const { overrides, damaged } = readOverrides(store);
  const items = MENU_SEED.map((item) => ({
    ...item,
    prices: { ...item.prices, ...overrides[item.id]?.prices },
    soldOut: !!overrides[item.id]?.soldOut,
  }));
  return { items, damaged };
}

export function saveOverride(id, changes, store = browserStore()) {
  if (changes.prices) assertAllowed('changePrice', store);
  if ('soldOut' in changes) assertAllowed('toggleSoldOut', store);
  if (changes.prices && !Object.values(changes.prices).every(validPrice)) throw new Error('Enter a price above zero');
  const { overrides } = readOverrides(store);
  const current = overrides[id] ?? {};
  overrides[id] = { ...current, ...changes, prices: { ...current.prices, ...changes.prices } };
  writeOverrides(overrides, store);
}

export function resetMenu({ confirm } = {}, store = browserStore()) {
  assertAllowed('changePrice', store);
  if (confirm !== true) return false;
  try { store.removeItem(MENU_KEY); return true; } catch { return false; }
}

const pad = (n) => String(n).padStart(2, '0');

// Stores a copy first, so a blocked download does not lose the day.
export function archiveAndReset({ confirm } = {}, store = browserStore(), now = new Date()) {
  assertAllowed('closeDay', store);
  if (confirm !== true) return null;
  const backup = {
    name: `scoop-and-sip-backup-${localDate(now)}-${pad(now.getHours())}${pad(now.getMinutes())}.json`,
    json: exportJSON({ ...loadDay(store), menuOverrides: readOverrides(store).overrides }),
  };
  try { store.setItem(BACKUP_KEY, JSON.stringify(backup)); }
  catch { throw new Error('Backup copy could not be saved, so the day was not cleared'); }
  if (!resetDay({ confirm: true }, store)) throw new Error('Reset failed');
  return backup;
}

export function loadLastBackup(store = browserStore()) {
  try { return JSON.parse(store.getItem(BACKUP_KEY)); } catch { return null; }
}
