import { test, expect } from '@playwright/test';

test('checkout, PO and petty cash reconcile on the DTR', async ({ page }) => {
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

test('draft survives navigation; a voided sale leaves the totals', async ({ page }) => {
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

test('short cash is blocked, change is shown, sold-out items cannot be sold', async ({ page }) => {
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
