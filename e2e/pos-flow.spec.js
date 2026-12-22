import { test, expect } from '@playwright/test';
import { readDay, addDrink, addPettyCash, addOrder, voidFirst } from './helpers.js';

test('checkout, PO and petty cash reconcile on the DTR', { tag: ['@smoke', '@critical'] }, async ({ page }) => {
  await page.goto('/pos');
  await page.getByRole('button', { name: 'Milk Tea', exact: true }).click();
  await page.getByRole('button', { name: /^Okinawa/ }).click();
  await page.getByRole('button', { name: 'Add to order' }).click();
  await page.getByRole('button', { name: 'Cash', exact: true }).click();
  await page.getByRole('button', { name: 'Exact' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByRole('status')).toContainText('Saved TXN-');

  await page.goto('/purchase-orders');
  await page.getByLabel('Supplier').fill('Ice Co');
  await page.getByLabel('Item').fill('Ice');
  await page.getByLabel('Quantity').fill('2');
  await page.getByLabel('Unit cost').fill('100');
  await page.getByRole('button', { name: 'Add order' }).click();
  await page.getByRole('button', { name: 'Ordered' }).click();
  await expect(page.getByRole('button', { name: 'Received' })).toBeVisible();

  await page.goto('/petty-cash');
  await page.getByLabel('Amount').fill('50');
  await page.getByLabel('Reason').fill('Napkins');
  await page.getByLabel('Staff name').fill('Ana');
  await page.getByRole('button', { name: 'Add entry' }).click();
  await expect(page.getByRole('cell', { name: 'Napkins' })).toBeVisible();

  await page.goto('/report');
  await page.getByLabel('Opening fund (₱)').fill('1000');
  await page.getByLabel('Actual counted cash').fill('800');
  await expect(page.getByTestId('expected')).toHaveText('₱808.00'); // 1000 + 58 - 50 - 200
  await expect(page.getByTestId('variance')).toHaveText('-₱8.00 Short');
});

test('draft survives navigation; a voided sale leaves the totals', { tag: '@critical' }, async ({ page }) => {
  await page.goto('/pos');
  await page.getByRole('button', { name: /^Shanghai Rice/ }).click();
  await page.getByRole('button', { name: 'Add to order' }).click();
  await page.getByLabel('Order note').fill('no egg');
  await page.getByRole('link', { name: 'Petty cash' }).click();
  await page.getByRole('link', { name: 'POS' }).click();
  await expect(page.getByLabel('Order note')).toHaveValue('no egg');
  await page.getByRole('button', { name: 'Cash', exact: true }).click();
  await page.getByRole('button', { name: 'Exact' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await page.getByRole('button', { name: 'Void', exact: true }).click();
  await page.getByLabel('Void reason').fill('wrong item');
  await page.getByRole('button', { name: 'Confirm void' }).click();
  await expect(page.getByText('Voided: wrong item')).toBeVisible();
  await page.getByRole('link', { name: 'DTR report' }).click();
  await expect(page.getByTestId('expected')).toHaveText('₱0.00');
  await expect(page.getByRole('heading', { name: 'Voided entries' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'wrong item' })).toBeVisible();
});

test('short cash is blocked, change is shown, sold-out items cannot be sold', { tag: '@critical' }, async ({ page }) => {
  await page.goto('/pos');
  await page.getByRole('button', { name: /^Shanghai Rice/ }).click();
  await page.getByRole('button', { name: 'Add to order' }).click();
  await page.getByRole('button', { name: 'Cash', exact: true }).click();
  await page.getByLabel('Cash tendered').fill('50');
  await expect(page.getByText('Short by ₱39.00')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Complete sale' })).toBeDisabled();
  await page.getByRole('button', { name: '₱100', exact: true }).click();
  await expect(page.getByText('Change due ₱11.00')).toBeVisible();
  await page.getByRole('link', { name: 'Menu' }).click();
  await page.getByLabel('Sold out: Shanghai Rice').check();
  await page.getByRole('link', { name: 'POS' }).click();
  await expect(page.getByRole('button', { name: /^Shanghai Rice.*Sold out/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Complete sale' })).toBeDisabled();
});

test('16oz and 22oz with add-ons keep their draft and compute change', { tag: ['@smoke', '@critical'] }, async ({ page }) => {
  await page.goto('/pos');
  await addDrink(page, '16oz');
  await addDrink(page, '22oz', 'Tapioca Pearl');
  await page.getByRole('button', { name: 'Cash', exact: true }).click();
  await page.getByLabel('Cash tendered').fill('200');
  await page.getByRole('link', { name: 'Petty cash' }).click();
  await page.getByRole('link', { name: 'POS' }).click();
  await expect(page).toHaveURL(/\/pos$/);
  await page.reload();
  await expect(page.getByLabel('Cash tendered')).toHaveValue('200');
  await expect(page.getByText('Total ₱146.00')).toBeVisible(); // 58 + 78 + 10
  await expect(page.getByText('Change due ₱54.00')).toBeVisible();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toContainText('Change ₱54.00');
  expect((await readDay(page)).sales[0]).toMatchObject({ cashTendered: 200, changeDue: 54 });
});

test('voided PO and petty cash stay on record but leave the cash math', { tag: '@critical' }, async ({ page }) => {
  await addPettyCash(page, '50', 'Napkins');
  await page.getByRole('button', { name: 'Void', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm void' }).click(); // blank reason is refused
  expect((await readDay(page)).pettyCash[0].status).toBeUndefined();
  await page.getByLabel('Void reason').fill('double entry');
  await page.getByRole('button', { name: 'Confirm void' }).click();
  await expect(page.getByText('Voided: double entry')).toBeVisible();

  await addOrder(page, '2', '100');
  await voidFirst(page, 'cancelled');
  await expect(page.getByText('Voided: cancelled')).toBeVisible();

  const day = await readDay(page);
  expect(day.pettyCash[0]).toMatchObject({ status: 'voided', voidReason: 'double entry' });
  expect(day.purchaseOrders[0]).toMatchObject({ status: 'voided', voidReason: 'cancelled' });
  await page.goto('/report');
  await expect(page.getByTestId('expected')).toHaveText('₱0.00');
  await expect(page.getByRole('cell', { name: 'double entry' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'cancelled' })).toBeVisible();
});
