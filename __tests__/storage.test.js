import { describe, it, expect, beforeEach } from 'vitest';
import { STORAGE_KEY, emptyDay, loadDay, saveDay, addRecord, updateRecord, resetDay, updateDay, importCSV, voidRecord, DRAFT_KEY, saveDraft, loadDraft, clearDraft, exportJSON, importJSON, exportCSV } from '../src/lib/storage.js';

let store;
beforeEach(() => {
  const m = new Map();
  store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
});

describe('storage', () => {
  it('returns an empty day when nothing is saved', () => expect(loadDay(store).sales).toEqual([]));
  it('round-trips records with id and timestamp', () => {
    addRecord('sales', { paymentMethod: 'Cash', items: [] }, store);
    const [sale] = loadDay(store).sales;
    expect(sale.id).toMatch(/^TXN-/);
    expect(sale.timestamp).toBeTruthy();
  });
  it('keeps a copy of corrupt data', () => {
    store.setItem(STORAGE_KEY, '{oops');
    expect(() => loadDay(store)).toThrow('damaged');
    expect(store.getItem(STORAGE_KEY + ':corrupt')).toBe('{oops');
  });
  it('reports a failed write', () => {
    store.setItem = () => { throw new Error('QuotaExceeded'); };
    expect(saveDay(emptyDay(), store)).toBe(false);
    expect(() => addRecord('sales', { paymentMethod: 'Cash', items: [] }, store)).toThrow('not saved');
  });
  it('resets only when confirmed', () => {
    addRecord('pettyCash', { type: 'out', amount: 5 }, store);
    expect(resetDay({}, store)).toBe(false);
    expect(loadDay(store).pettyCash).toHaveLength(1);
    expect(resetDay({ confirm: true }, store)).toBe(true);
    expect(loadDay(store).pettyCash).toEqual([]);
  });
  it('restores a JSON backup', () => {
    const json = exportJSON({ ...emptyDay(), openingFund: 500 });
    importJSON(json, store);
    expect(loadDay(store).openingFund).toBe(500);
  });
  it('rejects a bad backup without overwriting', () => {
    saveDay({ ...emptyDay(), openingFund: 7 }, store);
    expect(() => importJSON('{"version":1}', store)).toThrow('Invalid backup');
    expect(loadDay(store).openingFund).toBe(7);
  });
  it('escapes CSV text and formulas', () => {
    const csv = exportCSV({ ...emptyDay(), pettyCash: [{ id: 'PC-1', type: 'out', amount: 5, reason: '=ice, "bag"' }] });
    expect(csv).toContain(`"'=ice, ""bag"""`);
  });
});

describe('updateRecord', () => {
  it('changes one record and keeps its id', () => {
    const po = addRecord('purchaseOrders', { status: 'Ordered', qty: 1, unitCost: 1 }, store);
    updateRecord('purchaseOrders', po.id, { status: 'Received' }, store);
    expect(loadDay(store).purchaseOrders).toEqual([{ ...po, status: 'Received' }]);
  });
  it('rejects a missing id', () => expect(() => updateRecord('sales', 'nope', {}, store)).toThrow('not found'));
});

describe('DTR helpers', () => {
  it('updates only day header fields', () => {
    updateDay({ openingFund: 1000, sales: null }, store);
    expect(loadDay(store).openingFund).toBe(1000);
    expect(loadDay(store).sales).toEqual([]);
  });
  it('does not keep the old business date after reset', () => {
    updateDay({ businessDate: '2020-01-01' }, store);
    resetDay({ confirm: true }, store);
    expect(store.getItem(STORAGE_KEY)).toBeNull();
  });
  it('round-trips a CSV backup', () => {
    addRecord('pettyCash', { type: 'out', amount: 5, reason: 'ice, "bag"\nextra', staff: '=A' }, store);
    updateDay({ openingFund: 250, preparedBy: 'Ana' }, store);
    const before = loadDay(store);
    const csv = exportCSV(before);
    resetDay({ confirm: true }, store);
    importCSV(csv, store);
    expect(loadDay(store)).toEqual(before);
  });
  it('rejects an unrelated CSV', () => expect(() => importCSV('a,b\n1,2', store)).toThrow('Invalid backup'));
});

describe('restore validation', () => {
  it.each([
    ['unknown payment', { sales: [{ paymentMethod: 'IOU', items: [] }] }],
    ['sale without items', { sales: [{ paymentMethod: 'Cash' }] }],
    ['null entry', { pettyCash: [null] }],
    ['text amount', { pettyCash: [{ type: 'out', amount: 'x' }] }],
  ])('rejects %s', (_, bad) => {
    expect(() => importJSON(JSON.stringify({ ...emptyDay(), ...bad }), store)).toThrow('Invalid backup');
  });
});

describe('voids', () => {
  const entry = () => addRecord('pettyCash', { type: 'out', amount: 5 }, store);
  it('keeps the record with reason and time', () => {
    voidRecord('pettyCash', entry().id, ' typo ', store);
    const [r] = loadDay(store).pettyCash;
    expect(r).toMatchObject({ amount: 5, status: 'voided', voidReason: 'typo' });
    expect(r.voidedAt).toBeTruthy();
  });
  it('requires a reason', () => expect(() => voidRecord('pettyCash', entry().id, '  ', store)).toThrow('reason'));
  it('locks a voided record', () => {
    const { id } = entry();
    voidRecord('pettyCash', id, 'x', store);
    expect(() => updateRecord('pettyCash', id, { status: 'Received' }, store)).toThrow('voided');
  });
});

describe('corrupted data', () => {
  it.each(['', '{oops', 'null', '{"version":1}', JSON.stringify({ ...emptyDay(), openingFund: 'x' })])('blocks %j and leaves it in place', (raw) => {
    store.setItem(STORAGE_KEY, raw);
    expect(() => addRecord('pettyCash', { type: 'out', amount: 1 }, store)).toThrow('damaged');
    expect(store.getItem(STORAGE_KEY)).toBe(raw);
  });
  it('can be restored over, keeping the raw copy', () => {
    store.setItem(STORAGE_KEY, '{oops');
    expect(() => loadDay(store)).toThrow();
    importJSON(exportJSON(emptyDay()), store);
    expect(loadDay(store).sales).toEqual([]);
    expect(store.getItem(STORAGE_KEY + ':corrupt')).toBe('{oops');
  });
});

describe('POS draft', () => {
  const draft = { cart: [{ name: 'Taro', qty: 1, unitPrice: 58 }], payment: 'Cash', note: 'less ice' };
  it('saves, loads and clears without touching sales', () => {
    saveDraft(draft, store);
    expect(loadDraft(store)).toEqual(draft);
    expect(loadDay(store).sales).toEqual([]);
    clearDraft(store);
    expect(loadDraft(store).cart).toEqual([]);
  });
  it('flags and preserves a damaged draft', () => {
    store.setItem(DRAFT_KEY, '{bad');
    expect(loadDraft(store).damaged).toBe(true);
    expect(store.getItem(DRAFT_KEY + ':corrupt')).toBe('{bad');
  });
});

import { loadMenu, saveOverride, resetMenu, archiveAndReset, loadLastBackup } from '../src/lib/storage.js';
const items = [{ qty: 1, unitPrice: 58, addOns: [] }];
const first = () => loadMenu(store).items[0];

describe('cash sales', () => {
  it('stores tendered and computed change', () => {
    expect(addRecord('sales', { paymentMethod: 'Cash', items, cashTendered: 100 }, store).changeDue).toBe(42);
  });
  it('refuses short tender', () => {
    expect(() => addRecord('sales', { paymentMethod: 'Cash', items, cashTendered: 50 }, store)).toThrow('less than');
    expect(loadDay(store).sales).toEqual([]);
  });
});

describe('menu overrides', () => {
  it('merges price and sold-out over the seed, then resets', () => {
    const seed = first();
    saveOverride(seed.id, { prices: { default: 95 } }, store);
    saveOverride(seed.id, { soldOut: true }, store);
    expect(first()).toMatchObject({ prices: { default: 95 }, soldOut: true });
    expect(resetMenu({ confirm: true }, store)).toBe(true);
    expect(first()).toEqual({ ...seed, soldOut: false });
  });
  it('rejects a zero price', () => expect(() => saveOverride(first().id, { prices: { default: 0 } }, store)).toThrow('price'));
  it('flags damaged overrides and keeps a copy', () => {
    store.setItem('scoopAndSip:menu', '{bad');
    expect(loadMenu(store).damaged).toBe(true);
    expect(store.getItem('scoopAndSip:menu:corrupt')).toBe('{bad');
  });
});

describe('backup before reset', () => {
  it('keeps a restorable copy of records and menu', () => {
    addRecord('sales', { paymentMethod: 'Cash', items }, store);
    saveOverride(first().id, { soldOut: true }, store);
    const backup = archiveAndReset({ confirm: true }, store, new Date(2026, 11, 21, 21, 5));
    expect(backup.name).toBe('scoop-and-sip-backup-2026-12-21-2105.json');
    expect(loadLastBackup(store)).toEqual(backup);
    expect(loadDay(store).sales).toEqual([]);
    resetMenu({ confirm: true }, store);
    importJSON(backup.json, store);
    expect(loadDay(store).sales).toHaveLength(1);
    expect(loadDay(store).menuOverrides).toBeUndefined();
    expect(first().soldOut).toBe(true);
  });
  it('does not clear if the copy cannot be saved', () => {
    addRecord('sales', { paymentMethod: 'Cash', items }, store);
    store.setItem = () => { throw new Error('full'); };
    expect(() => archiveAndReset({ confirm: true }, store)).toThrow('not cleared');
    expect(loadDay(store).sales).toHaveLength(1);
  });
});
