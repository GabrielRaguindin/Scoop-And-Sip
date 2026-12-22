import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } }); // starts signed out

const PAGES = ['/pos', '/purchase-orders', '/petty-cash', '/menu', '/report'];

for (const path of PAGES) {
  test(`signed out, ${path} goes to login`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
  });
}

test('signup, logout, then login back to the requested page', async ({ page }) => {
  const email = `owner-${Date.now()}@example.test`;
  await page.goto('/signup');
  await page.getByLabel('Your name').fill('New Owner');
  await page.getByLabel('Cafe name').fill('Test Cafe');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a long password');
  await page.getByLabel('Signup code').fill(process.env.SIGNUP_CODE);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('New Owner')).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/report');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('wrong password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Email or password is incorrect')).toBeVisible();
  await page.getByLabel('Password').fill('a long password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/report$/);
  await expect(page.getByText('New Owner')).toBeVisible();
});

test('a forged session cookie gets 401 from the API', async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: 'sns_session', value: 'forged', url: baseURL }]);
  const res = await page.request.get('/api/me');
  expect(res.status()).toBe(401);
});
