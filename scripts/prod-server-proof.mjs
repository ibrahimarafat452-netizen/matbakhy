import { chromium } from 'playwright';
const beacons = [];
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const p = await c.newPage();
if (!process.env.ALLOW_LIBRARY) await p.route('**/library/**', (r) => r.fulfill({ status: 404, body: '' }));
await p.route('**/api/ev', async (r) => { beacons.push(r.request().postData() || ''); return r.fulfill({ status: 204 }); });
const tap = (n) => p.evaluate((x) => { const el = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === x); if (!el) return false; el.click(); return true; }, n);
const tapRe = (s) => p.evaluate((src) => { const rx = new RegExp(src); const el = [...document.querySelectorAll('button')].find((e) => rx.test(e.textContent.trim())); if (!el) return null; el.click(); return el.textContent.trim(); }, s);
await p.goto('https://matbakhy.pages.dev/', { waitUntil: 'load' });
try { await p.waitForFunction(() => { try { return localStorage.getItem('matbakhy:prep:v1') === 'done'; } catch { return false; } }, null, { timeout: 55000 }); console.log('prep done'); } catch { console.log('prep did NOT finish in 55s'); }
await p.waitForTimeout(4500);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'تخطي'); if (x) x.click(); });
await p.waitForTimeout(600);
await tap('عشاء'); await p.waitForTimeout(1600);
for (const ing of ['طماطم', 'بصل', 'فراخ']) { await tap(ing); await p.waitForTimeout(450); }
await tapRe(/^كمّل/); await p.waitForTimeout(1400);
await tapRe(/هنعمل إيه/);
for (let i = 0; i < 200; i++) { const n = await p.evaluate(() => document.querySelectorAll('.dish').length); if (n >= 1) break; await p.waitForTimeout(80); }
console.log('cards:', await p.evaluate(() => document.querySelectorAll('.dish').length));
await p.waitForTimeout(800);
await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
await p.waitForTimeout(1200);
const parsed = beacons.map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter(Boolean);
console.log('beacons:', JSON.stringify(parsed));
await b.close();
