import { test, expect } from '@playwright/test';

const DEVICES = { laptop: { viewport: { width: 1366, height: 768 } }, tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true } };

// The shared owner sends an invite, and a fresh browser accepts it.
async function joinAs(role, owner, page, baseURL) {
  const headers = { origin: new URL(baseURL).origin };
  const invite = await owner.post('/api/invites', { headers, data: { role } });
  const token = (await invite.json()).path.split('/')[2];
  const email = `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;
  const joined = await page.request.post('/api/invites/accept', { headers, data: { token, email, name: `New ${role}`, password: 'a long password' } });
  expect(joined.status()).toBe(201);
  return headers;
}

async function sell(page) {
  await page.goto('/pos');
  await page.getByRole('button', { name: /^Shanghai Rice/ }).click();
  await page.getByRole('button', { name: 'Add to order' }).click();
  await page.getByRole('button', { name: 'Cash', exact: true }).click();
  await page.getByRole('button', { name: 'Exact' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
}

for (const [device, options] of Object.entries(DEVICES)) {
  test.describe(device, () => {
    for (const role of ['cashier', 'shift_lead']) {
      test(`${role} only gets what the role allows`, { tag: '@critical' }, async ({ browser, request, baseURL }) => {
        const context = await browser.newContext({ ...options, storageState: { cookies: [], origins: [] } });
        const page = await context.newPage();
        const headers = await joinAs(role, request, page, baseURL);
        await sell(page);
        await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible(); // the role is known by now
        const voidButton = page.getByRole('button', { name: 'Void', exact: true });
        if (role === 'cashier') {
          await voidButton.click();
          await page.getByLabel('Void reason').fill('wrong item');
          await page.getByRole('button', { name: 'Confirm void' }).click();
          await expect(page.getByText('Voided: wrong item (by New cashier)')).toBeVisible();
        } else {
          await expect(voidButton).toHaveCount(0);
        }

        await page.goto('/menu');
        await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
        await expect(page.getByLabel('Price: Shanghai Rice default')).toBeDisabled();
        await expect(page.getByLabel('Sold out: Shanghai Rice')).toBeDisabled();
        await expect(page.getByRole('link', { name: 'Staff' })).toHaveCount(0);

        await page.goto('/report');
        const exportButton = page.getByRole('button', { name: 'Export JSON' });
        await (role === 'shift_lead' ? expect(exportButton).toBeEnabled() : expect(exportButton).toBeDisabled());
        await expect(page.getByLabel('Import backup')).toBeDisabled();

        expect((await page.request.get('/api/staff')).status()).toBe(403);
        expect((await page.request.post('/api/invites', { headers, data: { role: 'owner' } })).status()).toBe(403);
        expect((await page.request.patch('/api/staff', { headers, data: {} })).status()).toBe(403);
        await context.close();
      });
    }
  });
}

test('the owner creates an invite link that works once', { tag: '@critical' }, async ({ page, browser }) => {
  await page.goto('/staff');
  await page.getByLabel('Invite as').selectOption('cashier');
  await page.getByRole('button', { name: 'Create invite link' }).click();
  const link = await page.getByLabel('Invite link').inputValue();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const guest = await context.newPage();
  const join = async (email) => {
    await guest.goto(link);
    await guest.getByLabel('Your name').fill('Guest');
    await guest.getByLabel('Email').fill(email);
    await guest.getByLabel('Password').fill('a long password');
    await guest.getByRole('button', { name: 'Join' }).click();
  };
  await join(`guest-${Date.now()}@example.test`);
  await expect(guest.getByRole('button', { name: 'Log out' })).toBeVisible();
  await join(`second-${Date.now()}@example.test`);
  await expect(guest.getByText('expired or was already used')).toBeVisible();
  await context.close();
});

test('role limits still apply offline', async ({ browser, request, baseURL }) => {
  test.skip(!process.env.CI, 'needs a production build');
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await joinAs('cashier', request, page, baseURL);
  await page.goto('/menu');
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('sns-pages-v1')).keys()).length)).toBeGreaterThanOrEqual(5);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByLabel('Price: Shanghai Rice default')).toBeDisabled();
  await expect(page.getByLabel('Sold out: Shanghai Rice')).toBeDisabled();
  await context.close();
});
