// QA screenshot: the opening screen at 390x844 (DPR 2), plus the mascot screen if it renders. Writes /tmp/shot-<tag>-*.png.
const { chromium } = require('playwright');

const URL = process.env.SHOT_URL || 'http://127.0.0.1:4176';
const TAG = process.env.SHOT_TAG || 'before';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-EG', deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(URL + '/', { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `/tmp/shot-${TAG}-opening.png`, animations: 'disabled' });
  const sizes = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.(webp|png|jpg)/.test(r.name)).map((r) => ({ n: r.name.split('/').pop(), kb: Math.round((r.transferSize || 0) / 1024) })));
  console.log('SHOT ' + TAG + ' ' + JSON.stringify(sizes));
  await browser.close();
})().catch((e) => { console.error('SHOT_FAIL', String(e).slice(0, 160)); process.exit(1); });
