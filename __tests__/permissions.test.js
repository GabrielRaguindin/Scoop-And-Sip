import { describe, it, expect } from 'vitest';
import { ROLES, ACTIONS, can } from '../src/lib/permissions.js';

// owner, shift_lead, cashier
const TABLE = {
  sell: [1, 1, 1],
  addPurchaseOrder: [1, 1, 1],
  addPettyCash: [1, 1, 1],
  printReport: [1, 1, 1],
  void: [1, 0, 1],
  changePrice: [1, 0, 0],
  toggleSoldOut: [1, 0, 0],
  closeDay: [1, 1, 0],
  exportData: [1, 1, 0],
  restoreData: [1, 0, 0],
  manageStaff: [1, 0, 0],
};
const pairs = Object.entries(TABLE).flatMap(([action, allowed]) => ['owner', 'shift_lead', 'cashier'].map((role, i) => [role, action, !!allowed[i]]));

describe('can(role, action)', () => {
  it('covers every role and action', () => {
    expect(ROLES).toEqual(['owner', 'shift_lead', 'cashier']);
    expect([...ACTIONS].sort()).toEqual(Object.keys(TABLE).sort());
  });
  it.each(pairs)('%s / %s is %s', (role, action, expected) => expect(can(role, action)).toBe(expected));
  it.each([[undefined, 'sell'], ['admin', 'sell'], ['owner', 'deleteEverything'], ['owner', 'toString']])('refuses %s / %s', (role, action) =>
    expect(can(role, action)).toBe(false));
});
