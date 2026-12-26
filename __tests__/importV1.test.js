import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseFile, planImport, toRows, MAX_FILE_BYTES } from '../src/lib/importV1.js';

const read = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const BACKUP = 'scoop-and-sip-backup-2026-12-20-2105.json';
const EARLY = 'scoop-and-sip-2026-12-20.json';
const file = (name, text = read(name)) => ({ name, text });
const edit = (name, change) => { const d = JSON.parse(read(name)); change(d); return JSON.stringify(d); };

describe('parseFile', () => {
  it('reads both V1 file types', () => {
    expect(parseFile(file(BACKUP)).menuOverrides).toBeTruthy();
    expect(parseFile(file(EARLY)).menuOverrides).toBeNull();
  });
  it('tells the owner what to do with a CSV', () => expect(parseFile(file('day.csv', 'a,b')).error).toMatch(/restore it in V1/i));
  it.each([
    ['not JSON', '{oops'],
    ['the wrong shape', '{"version":1}'],
    ['a bad date', edit(BACKUP, (d) => { d.businessDate = '20/12/2026'; })],
    ['a record with no id', edit(BACKUP, (d) => { delete d.sales[0].id; })],
    ['a repeated record id', edit(BACKUP, (d) => { d.sales[1].id = d.sales[0].id; })],
    ['a bad order status', edit(BACKUP, (d) => { d.purchaseOrders[0].status = 'Lost'; })],
    ['a void without a reason', edit(BACKUP, (d) => { delete d.sales[2].voidReason; })],
  ])('rejects %s', (_, text) => expect(parseFile(file('x.json', text)).error).toBeTruthy());
  it('rejects an oversized file', () => expect(parseFile(file('x.json', ' '.repeat(MAX_FILE_BYTES + 1))).error).toMatch(/too large/i));
});

describe('planImport', () => {
  it('matches V1 totals', () => {
    const [day] = planImport([file(BACKUP)]).days;
    expect(day.totals).toMatchObject({ split: { Cash: 89, GCash: 176 }, totalSales: 265, expectedCash: 859, overShort: -9 });
    expect(day.counts).toEqual({ sales: 3, purchaseOrders: 2, pettyCash: 2, voided: 1 });
  });
  it.each([['newest first', [BACKUP, EARLY]], ['oldest first', [EARLY, BACKUP]]])('merges copies of a day, keeping the void (%s)', (_, names) => {
    const { days } = planImport(names.map((n) => file(n)));
    expect(days).toHaveLength(1);
    expect(days[0].sales).toHaveLength(3);
    expect(days[0].sales.find((s) => s.id === 'TXN-TEST0003-CCCC').status).toBe('voided');
    expect(days[0].conflicts).toEqual([{ field: 'actualCash', values: expect.arrayContaining([850, 860]) }]);
  });
  it('applies the owner’s choice to a conflict', () => {
    const files = [file(BACKUP), file(EARLY)];
    const { key } = planImport(files).days[0];
    const [day] = planImport(files, { [key]: { actualCash: 860 } }).days;
    expect(day.conflicts).toEqual([]);
    expect(day.header.actualCash).toBe(860);
    expect(day.totals.overShort).toBe(1);
  });
  it('ignores a choice that no file contains', () => {
    const files = [file(BACKUP), file(EARLY)];
    const { key } = planImport(files).days[0];
    expect(planImport(files, { [key]: { actualCash: 999999 } }).days[0].conflicts).toHaveLength(1);
  });
  it('fills a blank value without calling it a conflict', () => {
    const blank = edit(EARLY, (d) => { d.actualCash = null; d.shift = ''; });
    const [day] = planImport([file(BACKUP), file(EARLY, blank)]).days;
    expect(day.header).toMatchObject({ actualCash: 850, shift: 'AM' });
    expect(day.conflicts).toEqual([]);
  });
  it('counts the same file once', () => {
    const plan = planImport([file(BACKUP), file('copy.json', read(BACKUP))]);
    expect(plan.days).toHaveLength(1);
    expect(plan.files).toHaveLength(1);
  });
  it('takes the date from the contents, not the filename', () =>
    expect(planImport([file('scoop-and-sip-1999-01-01.json', read(EARLY))]).days[0].header.businessDate).toBe('2026-12-20'));
  it('takes menu changes from the newest file that has them', () => {
    const older = edit(BACKUP, (d) => {
      d.businessDate = '2026-12-19'; d.sales = []; d.purchaseOrders = [];
      d.pettyCash = [{ type: 'out', amount: 1, id: 'PC-OLD', timestamp: '2026-12-19T01:00:00.000Z' }];
      d.menuOverrides = { 'rice-meals-shanghai-rice': { prices: { default: 90 } } };
    });
    const { menu, days } = planImport([file(BACKUP), file('old.json', older)]);
    expect(days).toHaveLength(2);
    expect(menu.from).toBe(BACKUP);
    expect(menu.overrides['rice-meals-shanghai-rice'].prices.default).toBe(95);
  });
  it('lists rejected files and keeps the good ones', () => {
    const plan = planImport([file(BACKUP), file('bad.json', '{oops')]);
    expect(plan.days).toHaveLength(1);
    expect(plan.rejected).toEqual([{ name: 'bad.json', error: expect.any(String) }]);
  });
});

describe('toRows', () => {
  it('converts money to centavos and keeps voids and PO status', () => {
    const rows = toRows(planImport([file(BACKUP)]).days[0]);
    expect(rows.day).toMatchObject({ business_date: '2026-12-20', opening_fund_c: 100000, actual_cash_c: 85000 });
    expect(rows.sales[1].items[0]).toMatchObject({ unitPriceC: 7800, addOns: [{ name: 'Tapioca Pearl', priceC: 1000 }] });
    expect(rows.sales[1].items[0].unitPrice).toBeUndefined();
    expect(rows.sales[2]).toMatchObject({ client_txn_id: 'TXN-TEST0003-CCCC', status: 'voided', void_reason: 'wrong item', created_by: null });
    expect(rows.purchaseOrders.map((p) => p.status)).toEqual(['Received', 'Ordered']);
    expect(rows.pettyCash[0]).toMatchObject({ amount_c: 5000, type: 'out', staff: 'TEST' });
  });
});
