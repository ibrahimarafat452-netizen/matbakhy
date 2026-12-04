import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/tmp/pw-badge', { channel: 'chrome', headless: true, viewport: { width: 360, height: 780 }, args: ['--no-sandbox'] });
const p = await ctx.newPage();
await p.goto('http://localhost:4789/map', { waitUntil: 'domcontentloaded', timeout: 30000 });
await p.waitForTimeout(3000);
const info = await p.evaluate(() => [...document.querySelectorAll('.fm-num, .fm-pin b')].map((e) => {
  const r = e.getBoundingClientRect();
  const cs = getComputedStyle(e);
  return { tag: e.tagName, text: JSON.stringify(e.textContent), color: cs.color, fs: cs.fontSize, l: Math.round(r.left), top: Math.round(r.top + window.scrollY), w: Math.round(r.width), h: Math.round(r.height), z: cs.zIndex, vis: cs.visibility, op: cs.opacity };
}));
console.log(JSON.stringify(info, null, 0));
await ctx.close();
