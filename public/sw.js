// Offline reload for the five work pages. Nothing from /api, /login or /signup is stored.
const PAGE_CACHE = 'sns-pages-v1';
const ASSET_CACHE = 'sns-assets-v1';
const PAGES = ['/pos', '/purchase-orders', '/petty-cash', '/menu', '/report'];
const LOGO = '/SnSlogo.jpg';
const MATCH = { ignoreVary: true };

// Bumped on logout, so work that started earlier cannot write pages back.
let session = 0;
let warming;

const isAsset = (url) => url.pathname.startsWith('/_next/static/') || url.pathname === '/_next/image' || url.pathname === LOGO;

// Scripts, styles and images that a page's HTML refers to.
function assetsIn(html) {
  const direct = html.match(/\/_next\/(?:static\/|image\?)[^"'\\\s)<>]+/g) ?? [];
  const bare = html.match(/(?<!\/_next\/)static\/(?:chunks|css|media)\/[^"'\\\s)<>]+/g) ?? [];
  return [LOGO, ...direct.map((u) => u.replaceAll('&amp;', '&')), ...bare.map((u) => `/_next/${u}`)];
}

async function cacheAsset(cache, path) {
  const url = new URL(path, self.location.origin);
  if (await cache.match(url.href, MATCH)) return;
  const response = await fetch(url.href);
  if (!response.ok) return;
  await cache.put(url.href, response.clone());
  if (!url.pathname.endsWith('.css')) return;
  // Fonts are only named inside the stylesheets.
  const fonts = [...(await response.text()).matchAll(/url\(["']?([^"')]+)/g)].map((m) => new URL(m[1], url));
  await Promise.all(fonts.filter((f) => f.origin === url.origin).map((f) => cacheAsset(cache, f.href)));
}

async function warm() {
  const started = session;
  const [pages, assets] = await Promise.all([caches.open(PAGE_CACHE), caches.open(ASSET_CACHE)]);
  for (const path of PAGES) {
    try {
      const response = await fetch(path, { cache: 'no-cache' });
      // Signed out, the guard redirects to /login: never store that.
      if (!response.ok || response.redirected) continue;
      const html = await response.clone().text();
      await Promise.all(assetsIn(html).map((asset) => cacheAsset(assets, asset)));
      if (session !== started) return;
      await pages.put(path, response); // last, so a cached page always has its files
    } catch { /* offline, or storage is full: keep what is already cached */ }
  }
}

async function loadPage(request, path) {
  const started = session;
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected && session === started) {
      const copy = response.clone();
      (await caches.open(PAGE_CACHE)).put(path, copy).catch(() => {});
    }
    return response;
  } catch (error) {
    const cached = await (await caches.open(PAGE_CACHE)).match(path, MATCH);
    if (!cached) throw error;
    const headers = new Headers(cached.headers);
    headers.set('x-sns-offline', '1');
    return new Response(cached.body, { status: cached.status, headers });
  }
}

async function loadAsset(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request.url, MATCH);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request.url, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    // A logo size that was never cached falls back to the original emblem.
    const logo = new URL(request.url).pathname === '/_next/image' && (await cache.match(LOGO, MATCH));
    if (logo) return logo;
    throw error;
  }
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('message', (event) => { if (event.data === 'warm') event.waitUntil((warming ??= warm().finally(() => { warming = undefined; }))); });

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
    session += 1;
    warming = undefined;
    event.waitUntil(caches.delete(PAGE_CACHE));
    return;
  }
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate' && PAGES.includes(url.pathname)) event.respondWith(loadPage(request, url.pathname));
  else if (isAsset(url)) event.respondWith(loadAsset(request));
});
