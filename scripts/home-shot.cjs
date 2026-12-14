// Home screen (390x844, DPR 2) from one URL, saved as /downloads/home-<tag>.png
const { chromium } = require('playwright');
const URL = process.env.SHOT_URL;
const TAG = process.env.SHOT_TAG;

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-EG', deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(URL + '/', { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `/downloads/home-${TAG}.png`, animations: 'disabled' });
  const info = await page.evaluate(async () => {
    const sw = await fetch('/sw.js').then((r) => r.text()).catch(() => '');
    const m = sw.match(/VERSION = '([a-z0-9]+)'/);
    const bundle = Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src')).find((s) => s && s.includes('/assets/index-'));
    return { sw: m ? m[1] : 'none', bundle };
  });
  console.log(`SHOT ${TAG} ${JSON.stringify(info)}`);
  await browser.close();
})().catch((e) => { console.error('FAIL ' + String(e).slice(0, 160)); process.exit(1); });
