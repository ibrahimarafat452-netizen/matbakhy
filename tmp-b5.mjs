import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/tmp/pw-badge5', { channel: 'chrome', headless: true, viewport: { width: 360, height: 780 }, args: ['--no-sandbox'] });
const p = await ctx.newPage();
await p.goto('http://localhost:4789/map', { waitUntil: 'domcontentloaded', timeout: 30000 });
await p.waitForTimeout(4500);
const info = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('.fm-dish')].map((b) => { const r = b.getBoundingClientRect(); return { top: Math.round(r.top + window.scrollY), h: Math.round(r.height), w: Math.round(r.width) }; });
  const labels = [...document.querySelectorAll('.fm-tag')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.slice(0, 12), top: Math.round(r.top + window.scrollY) }; });
  const plates = [...document.querySelectorAll('.fm-plate')].map((e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top + window.scrollY), h: Math.round(r.height), loaded: e.complete && e.naturalWidth > 0 }; });
  return { btns, labels, plates, mapH: Math.round(document.querySelector('.fm-map').getBoundingClientRect().height) };
});
console.log(JSON.stringify(info));
await p.screenshot({ path: '/downloads/map6-360.png', fullPage: true });
await ctx.close();
