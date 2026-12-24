import { test, expect } from '@playwright/test';

// The service worker only registers in production builds: CI=1, after `npm run build`.
test.skip(!process.env.CI, 'needs a production build');

const PAGES = [
  ['/pos', 'Point of sale'], ['/purchase-orders', 'Purchase orders'], ['/petty-cash', 'Petty cash'],
  ['/menu', 'Menu editor'], ['/report', 'Scoop and Sip'],
];
const PAGE_PATHS = PAGES.map(([p]) => p);
const DEVICES = { laptop: { viewport: { width: 1366, height: 768 } }, tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true } };

const cachedPaths = (page) => page.evaluate(async () => {
  const paths = [];
  for (const name of await caches.keys()) {
    for (const request of await (await caches.open(name)).keys()) paths.push(new URL(request.url).pathname);
  }
  return paths;
});

async function visitAll(page) {
  for (const [path] of PAGES) await page.goto(path);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => cachedPaths(page), { timeout: 15_000 }).toEqual(expect.arrayContaining(PAGES.map(([p]) => p)));
}

// React marks the DOM nodes it has taken over, so this proves the JavaScript loaded.
const hydrated = (page) => page.waitForFunction(() => Object.keys(document.querySelector('main') ?? {}).some((k) => k.startsWith('__react')));

for (const [device, options] of Object.entries(DEVICES)) {
  test.describe(device, () => {
    test.use(options);

    test('the five work pages reload offline', { tag: '@critical' }, async ({ page, context }) => {
      await visitAll(page);
      await context.setOffline(true);
      const broken = [];
      page.on('pageerror', (e) => broken.push(e.message));
      page.on('requestfailed', (r) => { if (r.url().includes('/_next/static/') && r.failure().errorText !== 'net::ERR_ABORTED') broken.push(`${r.url()} ${r.failure().errorText}`); });
      for (const [path, heading] of PAGES) {
        const response = await page.goto(path);
        // Set only by the service worker's fallback, so a page from the network cannot pass.
        expect(response.headers()['x-sns-offline']).toBe('1');
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        await hydrated(page);
        await page.reload();
        await hydrated(page);
      }
      await page.getByRole('link', { name: 'Petty cash' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Petty cash' })).toBeVisible();
      expect(broken).toEqual([]);
    });
  });
}

test('API and sign-in responses are never cached', { tag: '@critical' }, async ({ page }) => {
  await visitAll(page);
  await page.evaluate(() => fetch('/api/me'));
  await page.goto('/login');
  await page.goto('/signup');
  const paths = await cachedPaths(page);
  expect(paths.filter((p) => /^\/(api|login|signup)(\/|$)/.test(p))).toEqual([]);
});

test.describe('logout', () => {
  test.use({ storageState: { cookies: [], origins: [] } }); // its own session, so the shared one survives

  test('removes the cached pages, even while they are being cached', async ({ page, baseURL }) => {
    await page.request.post('/api/auth/login', { headers: { origin: new URL(baseURL).origin }, data: { email: 'e2e-owner@example.test', password: 'e2e-password-only' } });
    await visitAll(page);
    // Vary the gap, so some logouts land while pages are still being written.
    for (const gap of [0, 10, 20, 40, 80]) {
      await page.request.post('/api/auth/login', { headers: { origin: new URL(baseURL).origin }, data: { email: 'e2e-owner@example.test', password: 'e2e-password-only' } });
      await page.evaluate(async (ms) => {
        (await navigator.serviceWorker.ready).active.postMessage('warm');
        await new Promise((r) => setTimeout(r, ms));
        await fetch('/api/auth/logout', { method: 'POST' });
        await new Promise((r) => setTimeout(r, 1000)); // give a late write the chance to happen
      }, gap);
      expect((await cachedPaths(page)).filter((p) => PAGE_PATHS.includes(p)), `gap ${gap}ms`).toEqual([]);
    }
  });
});
