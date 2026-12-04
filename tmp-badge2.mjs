import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/tmp/pw-badge2', { channel: 'chrome', headless: true, viewport: { width: 360, height: 780 }, args: ['--no-sandbox'] });
const p = await ctx.newPage();
await p.goto('http://localhost:4789/map', { waitUntil: 'domcontentloaded', timeout: 30000 });
await p.waitForTimeout(3000);
const info = await p.evaluate(() => {
  const end = document.querySelector('.fm-end');
  const last = [...document.querySelectorAll('.fm-tag')].pop();
  const badges = [...document.querySelectorAll('.fm-num')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, l: Math.round(r.left), r: Math.round(window.innerWidth - r.right), top: Math.round(r.top + window.scrollY) }; });
  const er = end.getBoundingClientRect(); const lr = last.getBoundingClientRect();
  return { badges, gapToEnd: Math.round(er.top - lr.bottom), lastLabelBottom: Math.round(lr.bottom + window.scrollY), endTop: Math.round(er.top + window.scrollY) };
});
console.log(JSON.stringify(info));
await p.screenshot({ path: '/downloads/map3-360.png', fullPage: true });
await ctx.close();
