import { test, expect } from '@playwright/test';
import { readDownload, addPettyCash } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/report');
  await page.getByLabel('Prepared by').fill('Ana');
});

test('print view shows only the DTR and fits A4 and Letter', { tag: '@regression' }, async ({ page }) => {
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Reset day' })).toBeHidden();
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByText('Manager signature')).toBeVisible();
  for (const format of ['A4', 'Letter']) expect((await page.pdf({ format })).length).toBeGreaterThan(1000);
});

test('backups download and reset is guarded', { tag: '@critical' }, async ({ page }) => {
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

test('corrupted data shows a warning and is not overwritten', { tag: '@critical' }, async ({ page }) => {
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

test('reset downloads a timestamped backup and offers it again', { tag: '@critical' }, async ({ page }) => {
  await page.getByRole('checkbox').check();
  page.once('dialog', (d) => d.accept());
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Reset day' }).click();
  expect((await download).suggestedFilename()).toMatch(/^scoop-and-sip-backup-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Download last backup' })).toBeVisible();
});

test('print view lists entries and the reset backup contains them', { tag: '@critical' }, async ({ page }) => {
  await addPettyCash(page, '50', 'Napkins');
  await page.goto('/report');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('cell', { name: 'Napkins' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cash reconciliation' })).toBeVisible();
  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('checkbox').check();
  page.once('dialog', (d) => d.accept());
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Reset day' }).click();
  const backup = JSON.parse(await readDownload(await download));
  expect(backup.pettyCash[0]).toMatchObject({ amount: 50, reason: 'Napkins' });
  expect(backup).toHaveProperty('menuOverrides');
});

test('a damaged day can be restored from a backup file', { tag: '@critical' }, async ({ page }) => {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const json = await readDownload(await download);
  await page.evaluate(() => localStorage.setItem('scoopAndSip:activeDay', '{oops'));
  await page.reload();
  page.once('dialog', (d) => d.accept());
  await page.getByLabel('Restore from backup file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await expect(page.getByLabel('Prepared by')).toHaveValue('Ana');
});
