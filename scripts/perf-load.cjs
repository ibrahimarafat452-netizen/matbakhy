// QA perf probe, load half only: 390x844, CPU 4x, Slow 4G. Reports paint and navigation timings. No UI journey.
const { chromium } = require('playwright');
const fs = require('node:fs');

const URL = process.env.PERF_URL || 'http://127.0.0.1:4176';
const SLOW_4G = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };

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
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
  });
  const t0 = Date.now();
  await page.goto(URL + '/', { waitUntil: 'load', timeout: 90000 });
  const loadMs = Date.now() - t0;
  await page.waitForTimeout(4000);
  const nav = await page.evaluate(() => {
    const p = performance.getEntriesByType('paint');
    const n = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    const big = res.map((r) => ({ n: r.name.split('/').pop(), kb: Math.round((r.transferSize || 0) / 1024), ms: Math.round(r.duration) })).sort((a, b) => b.kb - a.kb).slice(0, 6);
    return {
      fcp: (p.find((x) => x.name === 'first-contentful-paint') || {}).startTime || null,
      lcp: window.__lcp || null,
      domInteractive: Math.round(n.domInteractive), domContentLoaded: Math.round(n.domContentLoadedEventEnd), loadEnd: Math.round(n.loadEventEnd),
      requests: res.length, transferKB: Math.round(res.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024), biggest: big,
    };
  });
  const out = { url: URL, loadMs, ...nav };
  console.log('PERF ' + JSON.stringify(out));
  fs.writeFileSync('/tmp/perf.json', JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => { console.error('PERF_FAIL', String(e).slice(0, 200)); process.exit(1); });
