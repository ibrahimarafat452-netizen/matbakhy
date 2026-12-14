// QA: open the fridge stage and screenshot the ingredient choices, with the liver chips in view.
const { chromium } = require('playwright');
const URL = process.env.SHOT_URL || 'http://127.0.0.1:4176';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-EG', deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(URL + '/', { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(5000);
  // tap the lunch button on the opening scene
  const lunch = page.getByText('غداء', { exact: true }).first();
  if (await lunch.count()) { await lunch.click({ timeout: 8000 }).catch(() => {}); }
  await page.waitForTimeout(3500);
  await page.screenshot({ path: '/tmp/fridge-1.png', animations: 'disabled' });
  const labels = await page.evaluate(() => Array.from(document.querySelectorAll('button,[role=button],a')).map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 60));
  console.log('LABELS ' + JSON.stringify(labels));
  // if a fridge "open" affordance exists, take it
  for (const t of ['افتح التلاجة', 'التلاجة', 'يلا', 'اختار']) {
    const el = page.getByText(t, { exact: false }).first();
    if (await el.count()) { await el.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(2500); break; }
  }
  await page.screenshot({ path: '/tmp/fridge-2.png', animations: 'disabled' });
  const liver = page.getByText('كبدة', { exact: false }).first();
  const has = await liver.count();
  console.log('LIVER_FOUND ' + has);
  if (has) { await liver.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(800); }
  await page.screenshot({ path: '/tmp/fridge-3.png', animations: 'disabled' });
  const texts = await page.evaluate(() => document.body.innerText.split('\n').map((s) => s.trim()).filter((s) => s.includes('كبدة')));
  console.log('LIVER_TEXTS ' + JSON.stringify(texts));
  await browser.close();
})().catch((e) => { console.error('FAIL ' + String(e).slice(0, 200)); process.exit(1); });
