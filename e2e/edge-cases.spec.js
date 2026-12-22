import { test, expect } from '@playwright/test';

async function sell(page) {
  await page.goto('/pos');
  await page.getByRole('button', { name: /^Shanghai Rice/ }).click();
  await page.getByRole('button', { name: 'Add to order' }).click();
  await page.getByRole('button', { name: 'Cash', exact: true }).click();
  await page.getByRole('button', { name: 'Exact' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByRole('status')).toContainText('Saved');
}

test('POS works without crypto.randomUUID (plain http on a tablet)', { tag: '@regression' }, async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(crypto, 'randomUUID', { value: undefined }); });
  await sell(page);
});

test('a sale made after ticking "saved" locks reset again', { tag: '@regression' }, async ({ page, context }) => {
  await page.goto('/report');
  await page.getByRole('checkbox').check();
  await sell(await context.newPage());
  await expect(page.getByRole('button', { name: 'Reset day' })).toBeDisabled();
});
