export const PAYMENT_METHODS = ['Cash', 'GCash', 'Maya', 'Card'];

// Math runs in integer centavos to avoid floating point drift.
const cents = (n) => Math.round((Number(n) || 0) * 100);
const peso = (c) => c / 100;
const sum = (list, fn) => list.reduce((total, x) => total + fn(x), 0);

const lineCents = ({ qty, unitPrice, addOns = [] }) => qty * (cents(unitPrice) + sum(addOns, (a) => cents(a.price)));
const saleCents = (sale) => sum(sale.items ?? [], lineCents);

const poCents = (p) => Math.round(p.qty * cents(p.unitCost));
export const poTotal = (p) => peso(poCents(p));
export const isActive = (r) => r.status !== 'voided';
export const lineTotal = (line) => peso(lineCents(line));
export const saleTotal = (sale) => peso(saleCents(sale));

export function paymentSplit(sales = []) {
  const split = Object.fromEntries(PAYMENT_METHODS.map((m) => [m, 0]));
  for (const sale of sales.filter(isActive)) {
    if (!(sale.paymentMethod in split)) throw new Error(`Unknown payment method: ${sale.paymentMethod}`);
    split[sale.paymentMethod] += saleCents(sale);
  }
  for (const m of PAYMENT_METHODS) split[m] = peso(split[m]);
  return split;
}

// null means the cash does not cover the total.
export function changeDue(total, tendered) {
  if (tendered === '' || tendered == null) return null;
  const change = cents(tendered) - cents(total);
  return change >= 0 ? peso(change) : null;
}

export const overShort = (actual, expected) => peso(cents(actual) - cents(expected));

export function summarizeDay({ openingFund = 0, actualCash = null, sales = [], pettyCash = [], purchaseOrders = [] }) {
  const split = paymentSplit(sales);
  // Net petty cash: money out minus money put back in.
  const petty = sum(pettyCash.filter(isActive), (e) => (e.type === 'in' ? -cents(e.amount) : cents(e.amount)));
  // Every Drawer Cash PO counts, Ordered or Received.
  const po = sum(purchaseOrders.filter((p) => isActive(p) && p.paymentSource === 'Drawer Cash'), poCents);
  const expectedCash = peso(cents(openingFund) + cents(split.Cash) - petty - po);
  return {
    split,
    totalSales: peso(sum(Object.values(split), cents)),
    cashPettyCash: peso(petty),
    cashPurchaseOrders: peso(po),
    expectedCash,
    overShort: actualCash === null || actualCash === '' ? null : overShort(actualCash, expectedCash),
  };
}
