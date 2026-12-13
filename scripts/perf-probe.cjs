// QA perf probe: the production-shaped build (UX2 flags), measured the way a phone meets it - 390x844, CPU throttled 4x,
// Slow 4G. Writes /tmp/perf.json. Not part of the suite.
const { chromium } = require('playwright');

const URL = process.env.PERF_URL || 'http://127.0.0.1:4176';

const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-EG', deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', SLOW_4G);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  await page.addInitScript(() => {
    window.__lcp = 0;
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__lcp = e.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {}
  });

  const t0 = Date.now();
  await page.goto(URL + '/', { waitUntil: 'load', timeout: 60000 });
  const loadMs = Date.now() - t0;
  await page.waitForTimeout(9000);

  const nav = await page.evaluate(() => {
    const p = performance.getEntriesByType('paint');
    const n = performance.getEntriesByType('navigation')[0];
    return {
      fcp: (p.find((x) => x.name === 'first-contentful-paint') || {}).startTime || null,
      lcp: window.__lcp || null,
      domInteractive: n.domInteractive,
      domContentLoaded: n.domContentLoadedEventEnd,
      loadEnd: n.loadEventEnd,
      transferKB: Math.round((n.transferSize || 0) / 1024),
    };
  });

  // the cook's journey: start -> pick three -> suggest
  const click = async (name) => {
    const b = page.getByRole('button', { name, exact: true }).first();
    await b.click({ timeout: 20000 });
  };
  const labels = async () => (await page.locator('button').allInnerTexts()).map((x) => x.trim()).filter(Boolean).slice(0, 25);
  const step = async (label, fn) => { try { await fn(); return true; } catch (e) { console.log('STEP_FAIL ' + label + ' :: ' + JSON.stringify(await labels())); await page.screenshot({ path: '/tmp/perf-fail.png' }); return false; } };
  // the opening scene animates in and its buttons are not hit-testable in a throttled headless run, so it is driven with
  // dispatched events (the same click handlers). Everything after this point is a normal tap.
  await page.waitForTimeout(6000);
  await step('meal', () => page.getByRole('button', { name: 'عشاء', exact: true }).first().click({ timeout: 25000, force: true }));
  await step('skip', () => page.getByRole('button', { name: 'تخطي', exact: true }).first().click({ timeout: 25000, force: true }));
  await page.waitForTimeout(3000);
  await step('world-meal', () => page.getByRole('button', { name: 'عشاء', exact: true }).first().click({ timeout: 25000, force: true }));
  await page.waitForTimeout(3000);
  console.log('AFTER_WORLD_MEAL ' + JSON.stringify(await labels()));
  const tNav = Date.now();
  await step('to-fridge', () => page.getByRole('button', { name: /المكونات|التلاجة/ }).first().click({ timeout: 15000 }));
  const fridgeMs = Date.now() - tNav;
  for (const n of ['فراخ', 'رز', 'بصل']) await click(n);
  await click('تمام');
  const tSuggest = Date.now();
  await page.getByRole('button', { name: 'اقترحلي أكلة' }).first().click({ timeout: 20000 });
  await page.locator('h1:not(.sr-only)').first().waitFor({ state: 'visible', timeout: 60000 });
  const firstDishMs = Date.now() - tSuggest;
  const firstDish = (await page.locator('h1:not(.sr-only)').first().innerText()).trim();

  // a second interaction on the same screen (the quiet arrow), to read interaction latency after the page is warm
  const tSwap = Date.now();
  const swap = page.getByRole('button', { name: /مفيش عاجبك|غيّرها|اقترح غيرها/ }).first();
  let swapMs = null;
  if (await swap.count()) { await swap.click({ timeout: 20000 }).catch(() => {}); swapMs = Date.now() - tSwap; }

  const out = { url: URL, loadMs, ...nav, fridgeMs, firstDishMs, firstDish, swapMs };
  console.log('PERF ' + JSON.stringify(out));
  require('node:fs').writeFileSync('/tmp/perf.json', JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => { console.error('PERF_FAIL', e); process.exit(1); });
