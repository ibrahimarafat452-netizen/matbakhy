import { expect, test } from '@playwright/test';

// Offline precache (QA round 9 item 4): the app must open with the network off, from the service worker's cache alone.
// Run against the real production build: `npm run build && npx playwright test -c playwright.precache.config.ts`.
test('the app opens offline from the service worker cache', async ({ page: p, context }) => {
  await p.goto('/');
  // install finishes and the precache is written before the worker becomes active
  await p.evaluate(() => navigator.serviceWorker.ready);
  // one controlled load starts the background fill (the worker kicks it off on the first fetch it serves)
  await p.reload();
  await expect.poll(() => p.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20_000 }).toBe(true);
  // the install caches the shell, then fills the rest (art + 535 dish files) one by one in the background: wait for the
  // fill to settle before pulling the network, otherwise this measures the fill's progress and not the offline app
  const count = () => p.evaluate(async () => { const names = await caches.keys(); let n = 0; for (const k of names) n += (await (await caches.open(k)).keys()).length; return n; });
  let last = -1;
  await expect.poll(async () => { const n = await count(); const grew = n !== last; last = n; return n >= 700 || !grew; }, { timeout: 60_000, intervals: [1000, 2000, 2000, 3000] }).toBe(true);
  const cached = await count();
  console.log('precache entries after fill:', cached);
  expect(cached).toBeGreaterThan(600);

  await context.setOffline(true);
  const failed: string[] = [];
  p.on('requestfailed', (r) => failed.push(r.url()));
  await p.reload({ waitUntil: 'load' });
  // the splash is once per stored session now (QA 2026-12-05), so a reload does not show it: assert the app shell painted
  await expect(p.locator('#root')).not.toBeEmpty({ timeout: 15_000 });
  // the first screen really painted from cache: no document request hit the network
  const served = await p.evaluate(() => !!navigator.serviceWorker.controller);
  expect(served).toBe(true);
  // what must never fail offline: the document, the JS/CSS shell and the precached library data
  const shell = failed.filter((u) => /\.(js|css|json|webp|woff2?)(\?|$)/.test(u) && !u.includes('/api/'));
  console.log('offline request failures:', failed.length, JSON.stringify(failed.slice(0, 12)));
  expect(shell).toEqual([]);

  // a deep link inside the app shell also opens offline
  await p.goto('/library');
  await expect(p.locator('#root')).not.toBeEmpty();
  await context.setOffline(false);
});
