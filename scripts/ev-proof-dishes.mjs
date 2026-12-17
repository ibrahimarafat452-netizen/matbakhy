// Proof that dishes_shown fires in BOTH paths, before anything is deployed.
// A: the phone's own library answers -> from=library.  B: the library is gone -> the app asks the server (stubbed here
// with the real recipes the library served a moment earlier) -> from=server. The beacon body is captured, never sent.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST = '/downloads/matbakhy/dist';
const PORT = 4173;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  let f = path.join(DIST, u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html');
  const ext = path.extname(f);
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(PORT, r));

const BASE = `http://127.0.0.1:${PORT}`;
const beacons = [];
let canned = null;
let genCalls = 0;
let killLibrary = false;

const tapText = (page, name) => page.evaluate((n) => { const el = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === n); if (!el) return false; el.click(); return true; }, name);
const tapRe = (page, src) => page.evaluate((s) => { const rx = new RegExp(s); const el = [...document.querySelectorAll('button')].find((e) => rx.test(e.textContent.trim())); if (!el) return null; el.click(); return el.textContent.trim(); }, src);

async function wire(page) {
  await page.route('**/library/**', async (route) => {
    if (killLibrary) return route.fulfill({ status: 404, body: '' });
    return route.continue();
  });
  await page.route('**/api/**', async (route) => {
    const u = route.request().url();
    if (u.includes('/api/ev')) { beacons.push(route.request().postData() || ''); return route.fulfill({ status: 204 }); }
    if (u.includes('/api/recipes/generate')) {
      genCalls++;
      if (!canned) return route.fulfill({ status: 500, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(canned) });
    }
    if (u.includes('/api/quota')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ limit: 5, remaining: 5, used: 0, resetAt: '' }) });
    return route.fulfill({ status: 404, body: '' });
  });
}

async function flow(page, label) {
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => { try { return localStorage.getItem('matbakhy:prep:v1') === 'done'; } catch { return false; } }, null, { timeout: 240000 });
  await page.waitForTimeout(4500);
  await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'تخطي'); if (x) x.click(); });
  await page.waitForTimeout(600);
  await tapText(page, 'عشاء');
  await page.waitForTimeout(1500);
  for (const ing of ['طماطم', 'بصل', 'فراخ']) { await tapText(page, ing); await page.waitForTimeout(420); }
  await tapRe(page, /^كمّل/);
  await page.waitForTimeout(1200);
  await tapRe(page, /هنعمل إيه/);
  for (let i = 0; i < 140; i++) { const n = await page.evaluate(() => document.querySelectorAll('.dish').length); if (n >= 1) break; await page.waitForTimeout(60); }
  const cards = await page.evaluate(() => document.querySelectorAll('.dish').length);
  await page.waitForTimeout(600);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await page.waitForTimeout(900);
  console.log(`${label}: cards=${cards}`);
  return cards;
}

const b = await chromium.launch();

// A: the phone's library
const a = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const pa = await a.newPage();
await wire(pa);
await flow(pa, 'A/library');
// the real recipes the library served, kept for the server-path run
const raw = await pa.evaluate(() => { const k = Object.keys(sessionStorage).find((x) => x.startsWith('matbakhy:results:v1:')); return k ? sessionStorage.getItem(k) : null; });
console.log('cache hit:', !!raw);
if (raw) { canned = JSON.parse(raw); canned.metadata = { ...(canned.metadata || {}), model: 'server-proof' }; }
await a.close();

// B: the library is gone -> the server answers
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const pb = await c.newPage();
await wire(pb);
await pb.goto(BASE + '/', { waitUntil: 'load' });
await pb.waitForFunction(() => { try { return localStorage.getItem('matbakhy:prep:v1') === 'done'; } catch { return false; } }, null, { timeout: 240000 });
await pb.waitForTimeout(4500);
await pb.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'تخطي'); if (x) x.click(); });
await pb.waitForTimeout(600);
await tapText(pb, 'عشاء');
// the phone's copy of the library is gone and cannot be re-fetched: the app has to ask the server
killLibrary = true;
await pb.evaluate(() => new Promise((res) => { const r = indexedDB.deleteDatabase('matbakhy-library'); r.onsuccess = r.onerror = r.onblocked = () => res(0); }));
await pb.goto(BASE + '/', { waitUntil: 'load' });
await pb.waitForTimeout(4200);
await pb.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'تخطي'); if (x) x.click(); });
await pb.waitForTimeout(600);
await tapText(pb, 'عشاء');
await pb.waitForTimeout(1500);
for (const ing of ['طماطم', 'بصل', 'فراخ']) { await tapText(pb, ing); await pb.waitForTimeout(420); }
await tapRe(pb, /^كمّل/);
await pb.waitForTimeout(1200);
await tapRe(pb, /هنعمل إيه/);
for (let i = 0; i < 140; i++) { const n = await pb.evaluate(() => document.querySelectorAll('.dish').length); if (n >= 1) break; await pb.waitForTimeout(60); }
console.log('B cards:', await pb.evaluate(() => document.querySelectorAll('.dish').length), 'server calls:', genCalls);
await pb.waitForTimeout(600);
await pb.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
await pb.waitForTimeout(900);
await c.close();
await b.close();
server.close();

const parsed = beacons.map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter(Boolean);
const shows = parsed.filter((p) => Array.isArray(p.e) && p.e.includes('dishes_shown'));
console.log('beacons:', parsed.length, 'dishes_shown:', shows.length);
for (const s of shows) console.log('  dishes_shown p=', JSON.stringify(s.p), 'src=', s.src);
console.log('VERDICT', JSON.stringify({ library: shows.some((s) => s.p && s.p.from === 'library'), server: shows.some((s) => s.p && s.p.from === 'server') }));
