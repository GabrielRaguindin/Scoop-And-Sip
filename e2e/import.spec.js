import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const FILES = ['__tests__/fixtures/scoop-and-sip-backup-2026-12-20-2105.json', '__tests__/fixtures/scoop-and-sip-2026-12-20.json'];
const DEVICES = { laptop: { viewport: { width: 1366, height: 768 } }, tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true } };
const origin = (baseURL) => ({ origin: new URL(baseURL).origin });

// A new cafe for each test, so imports never see each other.
async function newOwner(page, baseURL) {
  const res = await page.request.post('/api/auth/signup', {
    headers: origin(baseURL),
    data: { email: `import-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`, password: 'a long password', name: 'Import Owner', cafeName: 'Import Cafe', code: process.env.SIGNUP_CODE },
  });
  expect(res.status()).toBe(201);
}

for (const [device, options] of Object.entries(DEVICES)) {
  test.describe(device, () => {
    test.use(options);

    test('owner previews, imports, reopens and prints a day', { tag: '@critical' }, async ({ page, baseURL }) => {
      await newOwner(page, baseURL);
      await page.goto('/import');
      await page.getByLabel('Backup files').setInputFiles(FILES);
      await expect(page.getByText('Expected cash ₱859.00')).toBeVisible();
      const save = page.getByRole('button', { name: 'Import', exact: true });
      await expect(save).toBeDisabled(); // counted cash differs between the two files
      await page.getByLabel('Keep which counted cash?').selectOption({ label: '850' });
      await expect(save).toBeEnabled();
      await save.click();
      await expect(page.getByText('Import saved')).toBeVisible();

      await page.getByLabel('Backup files').setInputFiles(FILES[0]);
      await expect(page.getByText('Already imported')).toBeVisible();

      await page.getByRole('link', { name: 'History' }).click();
      await page.getByRole('button', { name: /2026-12-20/ }).click();
      await expect(page.getByTestId('expected')).toHaveText('₱859.00');
      await expect(page.getByTestId('variance')).toHaveText('-₱9.00 Short');
      await page.emulateMedia({ media: 'print' });
      await expect(page.getByRole('button', { name: 'Save as PDF / Print' })).toBeHidden();
      await expect(page.getByRole('navigation')).toBeHidden();
      await expect(page.getByText('Manager signature')).toBeVisible();
      for (const format of ['A4', 'Letter']) expect((await page.pdf({ format })).length).toBeGreaterThan(1000);
    });
  });
}

test('staff cannot import or see history', { tag: '@critical' }, async ({ page, browser, baseURL }) => {
  await newOwner(page, baseURL);
  const invite = await page.request.post('/api/invites', { headers: origin(baseURL), data: { role: 'cashier' } });
  const token = (await invite.json()).path.split('/')[2];
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const staff = await context.newPage();
  const joined = await staff.request.post('/api/invites/accept', { headers: origin(baseURL), data: { token, email: `staff-${Date.now()}@example.test`, name: 'Staff', password: 'a long password' } });
  expect(joined.status()).toBe(201);
  for (const path of ['/api/import/preview', '/api/import/commit']) {
    expect((await staff.request.post(path, { headers: origin(baseURL), data: { files: [] } })).status()).toBe(403);
  }
  expect((await staff.request.get('/api/history')).status()).toBe(403);
  await staff.goto('/import');
  await expect(staff.getByRole('button', { name: 'Log out' })).toBeVisible();
  await expect(staff.getByText('Only the owner can import backups')).toBeVisible();
  await expect(staff.getByRole('link', { name: 'History' })).toHaveCount(0);
  await context.close();
});
