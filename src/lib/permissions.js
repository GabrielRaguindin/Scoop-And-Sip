// The one permission table, shared by screens and API routes.
export const ROLES = ['owner', 'shift_lead', 'cashier'];

const EVERYONE = ROLES;
const RULES = {
  sell: EVERYONE,
  addPurchaseOrder: EVERYONE,
  addPettyCash: EVERYONE,
  printReport: EVERYONE,
  void: ['owner', 'cashier'],
  changePrice: ['owner'],
  toggleSoldOut: ['owner'],
  closeDay: ['owner', 'shift_lead'],
  exportData: ['owner', 'shift_lead'],
  restoreData: ['owner'],
  manageStaff: ['owner'],
};

export const ACTIONS = Object.keys(RULES);

export const can = (role, action) => Object.hasOwn(RULES, action) && RULES[action].includes(role);
