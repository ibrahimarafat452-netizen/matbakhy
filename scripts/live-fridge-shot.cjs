// QA on the live site: splash -> meal -> fridge chips, screenshot with the liver chips in view.
const { chromium } = require('playwright');
const URL = process.env.SHOT_URL || 'https://matbakhy.pages.dev';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-EG', deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(URL + '/', { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(4000);
  const tap = async (label) => {
    const el = page.getByText(label, { exact: false }).first();
    if (await el.count()) { await el.click({ timeout: 6000 }).catch(() => {}); return true; }
    return false;
  };
  console.log('splash: ' + await tap('يلا نبدأ'));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: '/tmp/live-1.png', animations: 'disabled' });
  console.log('meal: ' + await tap('غداء'));
  await page.waitForTimeout(3000);
  console.log('all: ' + await tap('اختار من كل المكونات'));
  await page.waitForTimeout(2500);
  console.log('protein: ' + await tap('بروتين'));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: '/tmp/live-2.png', animations: 'disabled' });
  const liver = page.getByText('كبدة', { exact: false }).first();
  const found = await liver.count();
  console.log('LIVER_FOUND ' + found);
  if (found) { await liver.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(700); }
  await page.screenshot({ path: '/tmp/live-3.png', animations: 'disabled' });
  const texts = await page.evaluate(() => document.body.innerText.split('\n').map((s) => s.trim()).filter((s) => s.includes('كبدة')));
  console.log('LIVER_TEXTS ' + JSON.stringify(texts));
  const labels = await page.evaluate(() => Array.from(document.querySelectorAll('button,[role=button]')).map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 25));
  console.log('LABELS ' + JSON.stringify(labels));
  await browser.close();
})().catch((e) => { console.error('FAIL ' + String(e).slice(0, 200)); process.exit(1); });
