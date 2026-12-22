import { test, expect } from '@playwright/test';

test('front page shows today at a glance and starts an order', { tag: ['@smoke', '@critical'] }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('sales-today')).toHaveText('₱0.00');
  await page.getByRole('link', { name: 'Start an order' }).click();
  await expect(page).toHaveURL(/\/pos$/);
});
