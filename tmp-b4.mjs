import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/tmp/pw-badge4', { channel: 'chrome', headless: true, viewport: { width: 360, height: 780 }, args: ['--no-sandbox'] });
const p = await ctx.newPage();
await p.goto('http://localhost:4789/map', { waitUntil: 'domcontentloaded', timeout: 30000 });
await p.waitForTimeout(3000);
const nums = p.locator('.fm-num');
const n = await nums.count();
const info = await nums.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, w: Math.round(r.width), h: Math.round(r.height), fs: getComputedStyle(e).fontSize, l: Math.round(r.left), r: Math.round(window.innerWidth - r.right) }; }));
console.log('BADGES', JSON.stringify(info));
// crop the last two badges side by side at 100% (device scale 2 for a readable view of the same pixels)
if (n >= 4) {
  await nums.nth(2).screenshot({ path: '/downloads/badge-3.png' });
  await nums.nth(3).screenshot({ path: '/downloads/badge-5.png' });
}
await p.screenshot({ path: '/downloads/map5-360.png', fullPage: true });
await ctx.close();
