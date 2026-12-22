import { describe, it, expect } from 'vitest';
import { lineTotal, saleTotal, paymentSplit, summarizeDay, overShort } from '../src/lib/calculations.js';

const milkTea = { qty: 2, unitPrice: 58, addOns: [{ price: 10 }] };
const day = {
  openingFund: 1000,
  actualCash: 1100,
  sales: [
    { paymentMethod: 'Cash', items: [milkTea] },
    { paymentMethod: 'GCash', items: [{ qty: 1, unitPrice: 149 }] },
    { paymentMethod: 'Maya', items: [{ qty: 1, unitPrice: 99 }] },
    { paymentMethod: 'Card', items: [{ qty: 1, unitPrice: 220 }] },
  ],
  pettyCash: [{ type: 'out', amount: 100 }, { type: 'in', amount: 20 }],
  purchaseOrders: [
    { qty: 3, unitCost: 25.5, paymentSource: 'Drawer Cash' },
    { qty: 1, unitCost: 500, paymentSource: 'Owner/Bank Transfer' },
  ],
};

describe('totals', () => {
  it('charges add-ons on every unit', () => expect(lineTotal(milkTea)).toBe(136));
  it('avoids floating point drift', () =>
    expect(saleTotal({ items: [{ qty: 1, unitPrice: 0.1 }, { qty: 1, unitPrice: 0.2 }] })).toBe(0.3));
  it('splits by payment method', () =>
    expect(paymentSplit(day.sales)).toEqual({ Cash: 136, GCash: 149, Maya: 99, Card: 220 }));
  it('rejects an unknown payment method', () =>
    expect(() => paymentSplit([{ paymentMethod: 'IOU', items: [] }])).toThrow('IOU'));
});

describe('reconciliation', () => {
  it('computes expected cash from drawer movements only', () => {
    const s = summarizeDay(day);
    expect(s.cashPettyCash).toBe(80);
    expect(s.cashPurchaseOrders).toBe(76.5);
    expect(s.expectedCash).toBe(979.5); // 1000 + 136 - 80 - 76.5
    expect(s.overShort).toBe(120.5);
  });
  it('reports a shortage as negative', () => expect(overShort(900, 979.5)).toBe(-79.5));
  it('has no variance before cash is counted', () =>
    expect(summarizeDay({ ...day, actualCash: null }).overShort).toBeNull());
});

import { poTotal } from '../src/lib/calculations.js';
describe('PO rounding', () => {
  it('rounds a line the same way everywhere', () => expect(poTotal({ qty: 2.5, unitCost: 1.01 })).toBe(2.53));
});

describe('voided entries', () => {
  it('are excluded from splits and expected cash', () => {
    const v = (list) => list.map((r) => ({ ...r, status: 'voided' }));
    const s = summarizeDay({ ...day, sales: v(day.sales), pettyCash: v(day.pettyCash), purchaseOrders: v(day.purchaseOrders) });
    expect(s.totalSales).toBe(0);
    expect(s.expectedCash).toBe(1000);
  });
});

import { changeDue } from '../src/lib/calculations.js';
describe('change', () => {
  it('is exact to the centavo', () => expect(changeDue(58.1, 100)).toBe(41.9));
  it('is zero for exact payment', () => expect(changeDue(58, 58)).toBe(0));
  it('is null when short or blank', () => { expect(changeDue(58, 50)).toBeNull(); expect(changeDue(0, '')).toBeNull(); });
});
