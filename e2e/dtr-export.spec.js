import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/report');
  await page.getByLabel('Prepared by').fill('Ana');
});

test('print view shows only the DTR and fits A4 and Letter', async ({ page }) => {
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Reset day' })).toBeHidden();
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByText('Manager signature')).toBeVisible();
  for (const format of ['A4', 'Letter']) expect((await page.pdf({ format })).length).toBeGreaterThan(1000);
});

test('backups download and reset is guarded', async ({ page }) => {
  for (const type of ['JSON', 'CSV']) {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: `Export ${type}` }).click();
    expect((await download).suggestedFilename()).toMatch(new RegExp(`\\.${type.toLowerCase()}$`));
  }
  const reset = page.getByRole('button', { name: 'Reset day' });
  await expect(reset).toBeDisabled();
  await page.getByRole('checkbox').check();
  page.once('dialog', (d) => d.accept());
  await reset.click();
  await expect(page.getByLabel('Prepared by')).toHaveValue('');
});

test('corrupted data shows a warning and is not overwritten', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('scoopAndSip:activeDay', '{oops'));
  await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: 'damaged' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export raw backup' }).click();
  await download;
  expect(await page.evaluate(() => localStorage.getItem('scoopAndSip:activeDay'))).toBe('{oops');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Reset day' }).click();
  await expect(page.getByLabel('Prepared by')).toBeVisible();
});

test('reset downloads a timestamped backup and offers it again', async ({ page }) => {
  await page.getByRole('checkbox').check();
  page.once('dialog', (d) => d.accept());
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Reset day' }).click();
  expect((await download).suggestedFilename()).toMatch(/^scoop-and-sip-backup-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Download last backup' })).toBeVisible();
});
