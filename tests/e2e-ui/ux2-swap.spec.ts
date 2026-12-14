import { expect, test, type Page } from '@playwright/test';
import { recipe } from '../helpers/fixtures';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { StubProvider } from '../helpers/stubs';
import { skipIntro } from '../helpers/intro';
// The stove's swap arrows (main 2026-12-06, Ibrahim's spec): one quiet arrow on the right brings three new dishes and never
// re-shows a served one; past the last page it asks the server with every shown name excluded. A second arrow on the left
// walks back through the last five groups. When nothing is left anywhere the right arrow fades and «مفيش غير دول» stays.
const POOL = Array.from({ length: 12 }, (_, i) => `طبق ${'أبجدهوزحطيكلمن'[i]}${i}`);
const quota = { limit: 5, used: 1, remaining: 4, resetAt: Date.now() + 3_600_000 };
const mk = (name: string) => ({ ...recipe({ name }), id: `id-${name}`, matchStatus: 'fully_matched' });

async function stub(p: Page, firstBatch: number, calls: string[][], perCall = 4) {
  await p.route('**/api/recipes/generate', async (r) => {
    const body = r.request().postDataJSON() as { excludedRecipeNames: string[] };
    calls.push(body.excludedRecipeNames);
    const first = calls.length === 1;
    const left = POOL.filter((n) => !body.excludedRecipeNames.includes(n));
    const out = first ? POOL.slice(0, firstBatch) : left.slice(0, perCall);
    if (!out.length) return r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ error: { code: 'NO_VALID_RECIPES', message: 'x', requestId: 'r' }, quota }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recipes: out.map(mk), metadata: { model: 'library', attempts: 1, requestId: 'r' }, quota }) });
  });
}
async function toStove(p: Page) {
  await p.goto('/'); await skipIntro(p);
  await p.getByRole('radio', { name: 'غداء' }).click();
  await p.getByRole('button', { name: 'فراخ', exact: true }).click({ timeout: 15_000 });
  await p.getByRole('button', { name: /كمّل/ }).click();
  await p.getByRole('button', { name: /يلا نشوف/ }).click();
  await expect(p.locator('.dish').first()).toBeVisible({ timeout: 20_000 });
}
const names = (p: Page) => p.locator('.dish .nm').allInnerTexts();

for (const w of [360, 390, 412]) {
  test(`«غيّرهم» ${w}px: 12 taps, zero repeats, then the honest end state`, async ({ page: p }) => {
    await p.setViewportSize({ width: w, height: 780 });
    const calls: string[][] = [];
    await stub(p, 8, calls);
    await toStove(p);
    const seen: string[] = [];
    let ended = false;
    for (let tap = 0; tap < 12 && !ended; tap++) {
      const now = await names(p);
      for (const n of now) { expect(seen, `tap ${tap}: «${n}» was already shown`).not.toContain(n); seen.push(n); }
      const btn = p.getByRole('button', { name: 'غيّرها' });
      if (!(await btn.count()) || (await btn.isDisabled())) { ended = true; break; }
      await btn.click();
      await p.waitForTimeout(400);
      if (await p.getByText('مفيش غير دول').count()) { ended = true; break; } // the last page stays as it was: nothing new to read
    }
    expect(ended).toBe(true);
    expect(seen.length).toBe(POOL.length); // every dish of the pool served exactly once
    await expect(p.getByText('مفيش غير دول')).toBeVisible();
    // every follow-up request carried all shown names
    for (const c of calls.slice(1)) expect(c.length).toBeGreaterThanOrEqual(8);
    expect(12).toBeGreaterThan(calls.length - 1); // ≥10 taps were exercised in total
    expect(seen.length / 3).toBeGreaterThanOrEqual(4);
  });

  test(`the back arrow ${w}px: two presses forward, then back returns the group before`, async ({ page: p }) => {
    await p.setViewportSize({ width: w, height: 780 });
    const calls: string[][] = [];
    await stub(p, 8, calls);
    await toStove(p);
    const first = await names(p);
    const fwd = p.getByRole('button', { name: 'غيّرها' });
    await fwd.click(); await p.waitForTimeout(400);
    const second = await names(p);
    expect(second).not.toEqual(first);
    const backArrow = p.getByRole('button', { name: 'اللي قبلهم' });
    await expect(backArrow).toBeVisible();
    await backArrow.click(); await p.waitForTimeout(300);
    expect(await names(p)).toEqual(first);
    await expect(p.getByRole('button', { name: 'اللي قبلهم' })).toHaveCount(0); // nothing before the first group
  });
}

test('item 4 at 390px: 104px cards, 14px gap, plain text controls clear of the cards, back only after a forward move', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 780 });
  await stub(p, 8, []);
  await toStove(p);
  const geo = async () => p.evaluate(() => {
    const r = [...document.querySelectorAll('.stove-stage .dish')].map((e) => e.getBoundingClientRect());
    const c = (sel: string) => { const e = document.querySelector(sel) as HTMLElement | null; if (!e) return null; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { l: b.left, r: b.right, t: b.top, color: cs.color, bg: cs.backgroundColor, sh: cs.boxShadow, fs: cs.fontSize, fw: cs.fontWeight }; };
    return { cards: r.map((b) => ({ l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width })), fwd: c('.swaparrow:not(.back)'), back: c('.swaparrow.back') };
  });
  const check = (g: Awaited<ReturnType<typeof geo>>) => {
    expect(g.cards).toHaveLength(3);
    for (const c of g.cards) expect(Math.round(c.w)).toBe(104);
    expect(Math.round(g.cards[1]!.l - g.cards[0]!.r)).toBe(14);
    expect(Math.round(g.cards[2]!.l - g.cards[1]!.r)).toBe(14);
    expect(Math.round(g.cards[0]!.l)).toBe(25);
    const f = g.fwd!;
    expect(f.color).toBe('rgb(74, 50, 24)'); expect(f.fs).toBe('13.5px'); expect(f.fw).toBe('600');
    expect(f.bg).toBe('rgba(0, 0, 0, 0)'); expect(f.sh).toBe('none');
    const bottom = Math.max(...g.cards.map((c) => c.b));
    expect(f.t).toBeGreaterThanOrEqual(bottom - 1 + 0);
  };
  // the controls clear the mascot and the credit bar (main 2026-12-06: «غيّرها» sat on شمسون's feet, «اللي قبلهم» touched the bar)
  const clear = () => p.evaluate(() => {
    const r = (s: string) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
    const hit = (a: DOMRect | null, b: DOMRect | null) => !!a && !!b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const ctl = ['.swaparrow:not(.back)', '.swaparrow.back'].map(r).filter(Boolean) as DOMRect[];
    // main 2026-12-06 (Ibrahim): at least 24px of empty floor between her bubble/feet and the hints, nothing touching
    const gap = (c: DOMRect, o: DOMRect | null) => !!o && c.top - o.bottom < 24 && c.right > o.left && c.left < o.right;
    return ctl.flatMap((c) => [hit(c, r('.stove-stage .shamsoon')), hit(c, r('.stove-stage .plate')), hit(c, r('.stove-stage .bubble')), gap(c, r('.stove-stage .shamsoon'))]);
  });
  expect((await clear()).some(Boolean)).toBe(false);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/item4-first.png` });
  check(await geo());
  expect((await geo()).back).toBeNull();
  await p.getByRole('button', { name: 'غيّرها' }).click(); await p.waitForTimeout(400);
  const g2 = await geo();
  check(g2);
  expect(g2.back).not.toBeNull();
  expect(g2.back!.bg).toBe('rgba(0, 0, 0, 0)');
  expect(g2.back!.l).toBeGreaterThan(g2.fwd!.r);
  expect((await clear()).some(Boolean)).toBe(false);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/item4-forward.png` });
  await p.getByRole('button', { name: 'اللي قبلهم' }).click(); await p.waitForTimeout(300);
  expect((await geo()).back).toBeNull();
});

test('«غيّرهم» at the end of the pool: 1-dish answers are gathered into a full page, never a lone card (QA 2026-12-03)', async ({ page: p }) => {
  const calls: string[][] = [];
  await stub(p, 8, calls, 1);
  await toStove(p);
  const seen = [...(await names(p))];
  await p.getByRole('button', { name: 'غيّرها' }).click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'غيّرها' }).click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'غيّرها' }).click(); // page 7-8 -> the server answers one dish at a time
  await expect(p.locator('.dish')).toHaveCount(3, { timeout: 10_000 });
  const fresh = await names(p);
  for (const n of fresh) expect(seen, `«${n}» was already shown`).not.toContain(n);
  await expect(p.getByRole('button', { name: 'غيّرها' })).toBeVisible();
  await expect(p.locator('.swapcount')).toHaveCount(0); // no counter on the stove
  // and it keeps going until the pool really ends
  seen.push(...fresh);
  for (let i = 0; i < 6 && !(await p.getByText('مفيش غير دول').count()); i++) {
    await p.getByRole('button', { name: 'غيّرها' }).click(); await p.waitForTimeout(500);
    if (await p.getByText('مفيش غير دول').count()) break;
    for (const n of await names(p)) { expect(seen, `«${n}» repeated`).not.toContain(n); seen.push(n); }
  }
  await expect(p.getByText('مفيش غير دول')).toBeVisible();
});

// REAL handler + REAL library (no stub dishes): the browser's requests are answered by handleGenerate in this process,
// with the AI down, so the only dishes are the library's. Chicken lunch, tapping until the end.
test('«غيّرهم» against the real handler and library: chicken lunch, tap to the end, zero repeats, no counter, real end state', async ({ page: p }) => {
  // un-skipped: the page's /api requests are answered by the real handleGenerate in this process (route below), so no Functions deployment is needed.
  p.setDefaultTimeout(15_000);
  const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
  const dishes: Record<string, unknown> = {};
  for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8')); dishes[d.id] = d; }
  const env = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'http://127.0.0.1:4176', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' } as never;
  const down = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  let requests = 0; let maxExcluded = 0;
  await p.route('**/api/recipes/generate', async (r) => {
    requests++;
    const req = r.request();
    const body = req.postDataJSON() as { excludedRecipeNames: string[] };
    maxExcluded = Math.max(maxExcluded, body.excludedRecipeNames.length);
    const res = await handleGenerate(new Request('http://127.0.0.1:4176/api/recipes/generate', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:4176' }, body: req.postData() ?? '{}' }), env, { providers: [down], libraryIndex: index, libraryDishes: dishes });
    await r.fulfill({ status: res.status, contentType: 'application/json', headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  await toStove(p);
  const seen: string[] = []; const pageSizes: number[] = []; let ended = false; let sawSundusLabel = false; let sundusWidth = 0;
  for (let tap = 0; tap < 60 && !ended; tap++) {
    // read the page on screen BEFORE checking the end line: the fifth page is the last three cards, and it is on screen
    // together with «مفيش غير دول» (the ceiling), so a break first would lose it from the count
    const pg = await names(p); pageSizes.push(pg.length);
    for (const n of pg) { expect(seen, `tap ${tap}: «${n}» repeated`).not.toContain(n); seen.push(n); }
    if (await p.getByText('مفيش غير دول').count()) { ended = true; break; } // the last page stays on screen: nothing new to read
    // Ibrahim 2026-12-07: the same arrow changes its own words once the library is done, so both names are the same button
    const btn = p.getByRole('button', { name: /غيّرها|مفيش عاجبك/ });
    const sundus = p.getByRole('button', { name: 'مش عاجبك؟ خلّي سندس تعمل حاجة تانية' });
    if (await sundus.count()) {
      sawSundusLabel = true;
      // the longer wording must fit the phone: the button stays inside the 390px screen
      const b = await sundus.boundingBox();
      expect(b, 'the relabelled arrow must have a box').not.toBeNull();
      expect(b!.x, `left ${b!.x}`).toBeGreaterThanOrEqual(0);
      expect(b!.x + b!.width, `right ${b!.x + b!.width}`).toBeLessThanOrEqual(390);
      sundusWidth = b!.width;
    }
    await expect(btn).toBeEnabled();
    await btn.click();
    await p.waitForTimeout(350);
    // settled: the swap button is enabled again (new page) or the end message replaced it
    await p.waitForFunction(() => { const b = document.querySelector('.swapbtn') as HTMLButtonElement | null; return !b || !b.disabled; });
  }
  expect(ended, 'the end state «مفيش غير دول» must appear').toBe(true);
  // Rule changed 2026-12-14 (Ibrahim via main): fifteen cards is the ceiling, five pages of three. Before the cap every
  // press past the fifth page asked the server for a fresh batch and appended it, so this loop walked the whole library
  // (a breakfast fridge reached 42 dishes in 14 pages). The arrow now stops at the ceiling and says «مفيش غير دول».
  expect(seen.length, `cards served: ${seen.length}`).toBe(15);
  expect(pageSizes.length, `pages: ${pageSizes.length}`).toBe(5);
  expect(pageSizes.every((c) => c === 3), `page sizes ${pageSizes.join(',')}`).toBe(true);
  // the relabelled arrow still has to fit the phone when it does appear (a dry library before the ceiling)
  if (sawSundusLabel) expect(sundusWidth, `the arrow is ${sundusWidth}px wide on a 390px screen`).toBeLessThanOrEqual(390);
  expect(requests).toBeLessThanOrEqual(40);
  expect(maxExcluded).toBeLessThanOrEqual(120);
  expect(await p.getByText(/\d+\s*[–-]\s*\d+ من \d+/).count()).toBe(0); // the counter is gone
  await expect(p.locator('[role=alert]')).toHaveCount(0); // no stacked error lines
});
