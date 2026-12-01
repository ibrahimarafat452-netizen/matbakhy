import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';

// Phase 6 PWA: service worker serves the app shell with the origin unreachable; favorites
// and cook mode keep working; generating honestly says there is no connection.
//
// NOTE on method: Playwright's context.setOffline() emulation races with service-worker
// fetch handling in headless Chrome (controlled pages, populated caches, requests still
// fail). The honest offline condition is a real connection failure, so this file runs its
// own preview server on 4174 and KILLS it for the offline part. The shared webServer on
// 4173 is untouched for the other spec files.

const PORT = 4174;
const BASE = `http://127.0.0.1:${PORT}`;
let server: ChildProcess | null = null;

async function waitFor(up: boolean, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const alive = await fetch(`${BASE}/`, { cache: 'no-store' }).then((r) => r.ok).catch(() => false);
    if (alive === up) return;
    if (Date.now() > deadline) throw new Error(`server did not go ${up ? 'up' : 'down'} in time`);
    await new Promise((r) => setTimeout(r, 250));
  }
}
async function startServer() {
  if (server) return;
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { stdio: 'ignore', detached: true });
  await waitFor(true);
}
async function stopServer() {
  if (!server) return;
  // kill the whole process group: npx wraps vite, signalling npx alone leaves vite alive
  try { process.kill(-server.pid!, 'SIGKILL'); } catch { /* already dead */ }
  server = null;
  await waitFor(false);
}

test.use({ baseURL: BASE });
test.beforeAll(startServer);
test.afterAll(stopServer);

const chip = (p: Page, name: string) => p.getByTestId('catalog').getByRole('button', { name, exact: true });

async function waitForSW(page: Page) {
  // First visit: SW installs + activates but does NOT control the page (no clients.claim(),
  // by design so controllerchange only fires on real updates). navigator.serviceWorker.ready
  // resolves once active; the next navigation is then controlled (reload is racy, goto is not).
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('loqma-') && (await (await caches.open(k)).keys()).length > 0) return true;
    }
    return false;
  });
  const here = new URL(page.url()).pathname;
  await page.goto(here === '/ingredients' ? '/favorites' : '/ingredients');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}

test('manifest + icons are served', async ({ page }) => {
  const res = await page.request.get('/manifest.webmanifest');
  expect(res.ok()).toBeTruthy();
  const manifest = await res.json();
  expect(manifest.lang).toBe('ar-EG');
  expect(manifest.dir).toBe('rtl');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map((i: { src: string }) => i.src).sort()).toEqual(
    ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-192.png', '/icons/icon-maskable-512.png'].sort(),
  );
  for (const icon of manifest.icons) {
    expect((await page.request.get(icon.src)).ok()).toBeTruthy();
  }
  // name still comes from config only
  expect(typeof manifest.name).toBe('string');
  expect(manifest.name.length).toBeGreaterThan(0);
});

test('SW never caches /api responses', async ({ page }) => {
  await page.request.get('/api/__test-reset');
  await page.goto('/');
  await waitForSW(page);
  // an in-page API call while SW-controlled
  const quotaStatus = await page.evaluate(() => fetch('/api/quota').then((r) => r.status));
  expect(quotaStatus).toBe(200);
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    for (const key of keys) {
      const cache = await caches.open(key);
      const reqs = await cache.keys();
      if (reqs.some((r) => new URL(r.url).pathname.startsWith('/api/'))) return true;
    }
    return false;
  });
  expect(cached).toBe(false);
});

test('offline: shell loads, favorites + cook mode work, generate shows honest offline state', async ({ page }) => {
  await page.request.get('/api/__test-reset');

  // 1. Online: load the app, let the SW install, generate + favorite a recipe, enter cook mode.
  await page.goto('/ingredients');
  await waitForSW(page);
  await page.goto('/ingredients'); // waitForSW navigates away to gain control; come back
  await chip(page, 'فراخ').click();
  await chip(page, 'رز').click();
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
  await expect(page.getByTestId('recipe-card')).toHaveCount(3);
  await page.getByTestId('recipe-card').first().getByTestId('fav-toggle').click();
  await page.getByRole('link', { name: /فراخ مع رز/ }).first().click();
  await expect(page.getByTestId('ingredients-list')).toBeVisible();
  const recipeUrl = page.url();
  await page.getByTestId('start-cook').click();
  await expect(page.getByTestId('cook-progress')).toHaveText('خطوة 1 من 2');
  const cookUrl = page.url();

  // 2. The origin becomes unreachable (server process killed: a real connection failure).
  await stopServer();

  // 3. Hard reload of the app root offline: shell must come from the SW cache.
  await page.goto('/');
  await expect(page.locator('main')).toBeVisible();
  await expect(page.getByRole('navigation').first()).toBeVisible();

  // 4. Favorites still open offline; the saved recipe detail renders fully.
  await page.goto('/favorites');
  await expect(page.getByTestId('favorites-list')).toContainText('فراخ مع رز');
  await page.goto(recipeUrl);
  await expect(page.getByTestId('ingredients-list')).toContainText('200 جرام');

  // 5. Cook mode works offline, including stepping.
  await page.goto(cookUrl);
  await expect(page.getByTestId('cook-progress')).toHaveText('خطوة 1 من 2');
  await page.getByTestId('cook-next').click();
  await expect(page.getByTestId('cook-progress')).toHaveText('خطوة 2 من 2');

  // 6. Last suggestions are restored offline from storage (real recipes, not faked).
  await page.goto('/ingredients');
  await expect(chip(page, 'فراخ')).toHaveAttribute('aria-pressed', 'true'); // selection persisted
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
  await expect(page.getByTestId('recipe-card')).toHaveCount(3); // previous results rehydrated, no network

  // 7. A NEW generation attempt offline fails honestly with the NETWORK state.
  await page.getByRole('button', { name: 'زوّد' }).click(); // change servings -> rerun required
  await page.getByRole('button', { name: 'طبّق' }).click();
  await expect(page.getByText('مفيش اتصال بالنت')).toBeVisible();
  await expect(page.getByTestId('recipe-card')).toHaveCount(0);
});
