// Live challenge proof on production: render the real Turnstile widget in the live page, screenshot it,
// click it if Cloudflare asks, then send the AI-only request with the minted token.
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'https://matbakhy.pages.dev';
const SITE_KEY = '0x4AAAAAAGbRmw_4IzQm6qad';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-EG', deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(3000);

  // a visible widget on the live page, appearance:always so Cloudflare shows its box instead of hiding it
  await page.evaluate((sitekey) => {
    const d = document.createElement('div');
    d.id = 'qa-challenge';
    d.style.cssText = 'position:fixed;z-index:99999;top:40px;left:50%;transform:translateX(-50%);background:#fff;padding:10px;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.25)';
    document.body.appendChild(d);
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=qaTurnstileReady';
    window.qaTurnstileReady = () => {
      window.qaToken = '';
      window.qaInteractive = false;
      window.qaWidgetId = window.turnstile.render('#qa-challenge', {
        sitekey,
        appearance: 'always',
        callback: (t) => { window.qaToken = t; },
        'before-interactive-callback': () => { window.qaInteractive = true; },
        'error-callback': (c) => { window.qaError = String(c); return true; },
      });
    };
    document.head.appendChild(s);
  }, SITE_KEY);

  // wait up to 25s for either a token or an interactive challenge
  let state = { token: '', interactive: false, error: '' };
  for (let i = 0; i < 25; i++) {
    await page.waitForTimeout(1000);
    state = await page.evaluate(() => ({ token: window.qaToken || '', interactive: !!window.qaInteractive, error: window.qaError || '' }));
    if (state.token) break;
    if (state.interactive && i > 3) break;
  }
  console.log('CHALLENGE_STATE ' + JSON.stringify(state));
  await page.screenshot({ path: '/tmp/chal-1.png', animations: 'disabled' });

  // if Cloudflare asked for a tap, click the checkbox inside the widget
  if (!state.token) {
    const box = await page.$('#qa-challenge iframe');
    if (box) {
      const b = await box.boundingBox();
      if (b) {
        await page.mouse.click(b.x + b.width - 34, b.y + b.height / 2);
        await page.waitForTimeout(1200);
        if (!(await page.evaluate(() => !!window.qaToken))) await page.mouse.click(b.x + b.width - 34, b.y + b.height / 2);
      }
    }
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(1000);
      state = await page.evaluate(() => ({ token: window.qaToken || '', interactive: !!window.qaInteractive, error: window.qaError || '' }));
      if (state.token) break;
    }
    console.log('AFTER_CLICK ' + JSON.stringify(state));
    await page.screenshot({ path: '/tmp/chal-2.png', animations: 'disabled' });
  }

  // send the AI-only request with the minted token, from the live page
  const result = await page.evaluate(async (token) => {
    const res = await fetch('/api/recipes/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-turnstile-token': token },
      body: JSON.stringify({ ingredients: [{ name: 'كيوي', role: 'main' }, { name: 'جوز الهند', role: 'main' }], mealType: 'any', servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 1 }),
    });
    const j = await res.json().catch(() => ({}));
    return { status: res.status, code: j?.error?.code ?? null, model: j?.metadata?.model ?? null, dish: j?.recipes?.[0]?.name ?? null, used: j?.quota?.used ?? null };
  }, state.token);
  console.log('WITH_TOKEN ' + JSON.stringify(result));
  await page.screenshot({ path: '/tmp/chal-3.png', animations: 'disabled' });
  await browser.close();
})().catch((e) => { console.error('FAIL ' + String(e).slice(0, 200)); process.exit(1); });
