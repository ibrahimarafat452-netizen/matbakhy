// Home screen AFTER the opening screen, 390x844. Tries «يلا نبدأ» then «تخطي».
const { chromium } = require('playwright');
const URL = process.env.SHOT_URL;
const TAG = process.env.SHOT_TAG;

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-EG', deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(URL + '/', { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(5000);
  let tapped = '';
  for (const label of ['يلا نبدأ', 'تخطي']) {
    const el = page.getByText(label, { exact: true }).first();
    if (await el.count()) { await el.click({ timeout: 6000 }).catch(() => {}); tapped = label; break; }
  }
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `/downloads/home2-${TAG}.png`, animations: 'disabled' });
  const text = await page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 300));
  console.log(`HOME2 ${TAG} tapped=${tapped} :: ${text}`);
  await browser.close();
})().catch((e) => { console.error('FAIL ' + String(e).slice(0, 160)); process.exit(1); });
