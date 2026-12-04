import { expect, test, type Page, type Route } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// New UI (src/ui) end to end against the real handler + mock provider. Server quota is the truth:
// we read /api/quota with the page's own cookie jar.
const home = async (p: Page) => { await p.goto('/'); await p.getByRole('button', { name: 'تخطي' }).click(); await p.getByRole('button', { name: 'يلا نبدأ' }).click({ timeout: 3000 }).catch(() => {}); };
const pick = async (p: Page, names: string[]) => { for (const n of names) await p.getByRole('button', { name: n, exact: true }).click(); };
const serverQuota = async (p: Page) => (await (await p.request.get('/api/quota')).json()) as { limit: number; used: number; remaining: number; resetAt: number };
const scenario = (p: Page, name: string) => p.route('**/api/recipes/generate', (r: Route) => r.continue({ headers: { ...r.request().headers(), 'x-mock-scenario': name } }));
const apiError = (status: number, code: string, extra: Record<string, unknown> = {}, quota?: object) =>
  ({ status, contentType: 'application/json', body: JSON.stringify({ error: { code, message: code, requestId: 'req_test', ...extra }, ...(quota ? { quota } : {}) }) });
async function suggest(p: Page, names = ['فراخ', 'رز', 'بصل']) {
  await p.getByRole('button', { name: 'يلا نختار المكونات' }).click();
  await pick(p, names);
  await p.getByRole('button', { name: 'تمام', exact: true }).click();
  await p.getByRole('button', { name: 'اقترحلي أكلة' }).click();
}
const ANOTHER = 'اقترح غيرها'; // contract v1.2: one recipe per request, shown straight on the recipe screen
const START = 'ابدأ الطبخ خطوة بخطوة';
const startBtn = (p: Page) => p.getByRole('button', { name: START }).last(); // the outgoing screen can still be mounted during the route fade
const title = (p: Page) => p.locator('h1:not(.sr-only)').first();

test.beforeEach(async ({ page }, ti) => { ti.setTimeout(60_000); await page.request.get('/api/__test-reset'); });

test('no demo badge in the production build, and no external requests', async ({ page: p }) => {
  const external: string[] = [];
  p.on('request', (r) => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && u.protocol.startsWith('http')) external.push(r.url()); });
  await home(p);
  await expect(p.getByText('عرض تجريبي')).toHaveCount(0);
  await suggest(p);
  await expect(startBtn(p)).toBeVisible();
  await expect(p.getByText('عرض تجريبي')).toHaveCount(0);
  expect(external).toEqual([]);
});

test('full journey: quota from server, generate, detail, favorite + history persist across reload', async ({ page: p }) => {
  const errs: string[] = []; p.on('pageerror', (e) => { if (!/ServiceWorker/.test(String(e))) errs.push(String(e)); }); // sw.js is built by the full build script, not by this vite-only build
  await home(p);
  expect((await serverQuota(p)).remaining).toBe(5);
  await suggest(p);
  await expect(startBtn(p)).toBeVisible();
  expect((await serverQuota(p)).remaining).toBe(4);
  const first = (await title(p).innerText()).trim();
  expect(first).toBe('فراخ مع رز');
  await p.getByRole('button', { name: 'ضيفها للمفضلة' }).click();
  await p.reload();
  await expect(startBtn(p)).toBeVisible(); // recipe survives reload via cache
  await home(p);
  expect((await serverQuota(p)).remaining).toBe(4); // quota restored from /api/quota on load
  await p.getByRole('link', { name: 'المفضلة' }).click();
  await expect(p.getByText(first).first()).toBeVisible();
  await p.getByRole('link', { name: 'آخر وصفات' }).click();
  await expect(p.getByText(first).first()).toBeVisible();
  expect(errs).toEqual([]);
});

test('quota runs 5 to 0 through the UI, then the DEVICE_DAILY state', async ({ page: p }) => {
  await home(p); await suggest(p);
  await expect(startBtn(p)).toBeVisible();
  expect((await serverQuota(p)).remaining).toBe(4);
  for (let left = 3; left >= 0; left--) {
    await p.getByRole('button', { name: ANOTHER }).last().click();
    await expect(async () => expect((await serverQuota(p)).remaining).toBe(left)).toPass();
    await expect(startBtn(p)).toBeVisible();
  }
  // at 0 the quiet link is disabled (no numeric counter anywhere: the pill is gone)
  await expect(p.getByRole('button', { name: ANOTHER }).last()).toBeDisabled();
  await p.goto('/'); await p.getByRole('button', { name: 'تخطي' }).click({ timeout: 3000 }).catch(() => {}); await p.getByRole('button', { name: 'يلا نبدأ' }).click({ timeout: 3000 }).catch(() => {});
  expect((await serverQuota(p)).remaining).toBe(0);
});

test('RATE_LIMITED reason picks the text: DEVICE_DAILY vs GLOBAL_DAILY vs BURST', async ({ page: p }) => {
  const q = { limit: 5, used: 5, remaining: 0, resetAt: Date.now() + 3600_000 };
  await p.route('**/api/recipes/generate', (r) => r.fulfill(apiError(429, 'RATE_LIMITED', { reason: 'DEVICE_DAILY' }, q)));
  await home(p); await suggest(p);
  await expect(p.getByText('خلّصت اقتراحات النهارده')).toBeVisible();
  await expect(p.getByText('الخدمة زحمة النهارده')).toHaveCount(0);

  await p.unroute('**/api/recipes/generate');
  await p.route('**/api/recipes/generate', (r) => r.fulfill(apiError(429, 'RATE_LIMITED', { reason: 'GLOBAL_DAILY' }, { ...q, used: 1, remaining: 4 })));
  await home(p); await suggest(p);
  await expect(p.getByText('الخدمة زحمة النهارده')).toBeVisible();
  await expect(p.getByText('خلّصت اقتراحات النهارده')).toHaveCount(0);

  await p.unroute('**/api/recipes/generate');
  await p.route('**/api/recipes/generate', (r) => r.fulfill(apiError(429, 'RATE_LIMITED', { reason: 'BURST' }, { ...q, used: 1, remaining: 4 })));
  await home(p); await suggest(p);
  await expect(p.getByText('استنى لحظة')).toBeVisible();
});

test('CHALLENGE_REQUIRED shows a retryable error, retry succeeds once the challenge passes', async ({ page: p }) => {
  let blocked = true;
  await p.route('**/api/recipes/generate', (r) => (blocked ? r.fulfill(apiError(403, 'CHALLENGE_REQUIRED')) : r.continue()));
  await home(p); await suggest(p);
  await expect(p.getByText('حصلت مشكلة صغيرة')).toBeVisible(); // series copy: generic error for a failed first challenge
  blocked = false;
  await p.getByRole('button', { name: 'جرّب تاني' }).click();
  await expect(startBtn(p)).toBeVisible();
});

test('offline: NETWORK error shows the offline state, retry works when back online', async ({ page: p }) => {
  await home(p);
  await p.route('**/api/recipes/generate', (r) => r.abort('internetdisconnected')); // fetch rejects like an offline phone
  await suggest(p);
  await expect(p.getByText('مفيش اتصال بالنت')).toBeVisible();
  await p.unroute('**/api/recipes/generate');
  await p.getByRole('button', { name: 'جرّب تاني' }).click();
  await expect(startBtn(p)).toBeVisible();
});

test('suggest another (count 1, excludes the shown name) deducts one generation and shows a different recipe', async ({ page: p }) => {
  await home(p); await suggest(p);
  await expect(startBtn(p)).toBeVisible();
  const first = (await title(p).innerText()).trim();
  expect((await serverQuota(p)).remaining).toBe(4);
  await p.getByRole('button', { name: ANOTHER }).last().click();
  await expect(async () => expect((await serverQuota(p)).remaining).toBe(3)).toPass();
  await expect(async () => expect((await title(p).innerText()).trim()).not.toBe(first)).toPass();
});

test('failed generation is refunded (provider returns malformed output)', async ({ page: p }) => {
  await scenario(p, 'malformed');
  await home(p); await suggest(p);
  await expect(p.getByText('حاجة غلط حصلت')).toBeVisible({ timeout: 20_000 });
  expect((await serverQuota(p)).remaining).toBe(5);
});

test('all providers down: AI_UNAVAILABLE state with retry, nothing deducted', async ({ page: p }) => {
  let down = true;
  await p.route('**/api/recipes/generate', (r) => (down ? r.fulfill(apiError(503, 'AI_UNAVAILABLE')) : r.continue()));
  await home(p); await suggest(p);
  await expect(p.getByText('حاجة غلط حصلت')).toBeVisible({ timeout: 15_000 });
  expect((await serverQuota(p)).remaining).toBe(5);
  down = false;
  await p.getByRole('button', { name: 'جرّب تاني' }).click();
  await expect(startBtn(p)).toBeVisible();
});

test('NO_VALID_RECIPES shows the empty state; credits link present, no privacy page', async ({ page: p }) => {
  await scenario(p, 'empty');
  await home(p); await suggest(p);
  // the empty state's copy changed with the library-first screen: it now names what to add
  await expect(p.getByText('مفيش أكلة بالمكونات دي')).toBeVisible({ timeout: 15_000 });
  await home(p);
  await expect(p.getByRole('link', { name: 'الحقوق' })).toBeVisible();
  await expect(p.getByText(/الخصوصية/)).toHaveCount(0);
});

test('app name comes from one place', async ({ page: p }) => {
  await home(p);
  await expect(p.getByText('مطبخي').first()).toBeVisible();
  await expect(p.getByText('لُقمة')).toHaveCount(0);
});

test('dev-states panel is not available in the production build', async ({ page: p }) => {
  await home(p);
  await p.getByRole('button', { name: 'الإعدادات' }).click();
  for (let i = 0; i < 6; i++) await p.getByRole('button', { name: /الإصدار|0\.1/ }).click();
  await expect(p.getByText('حالات الشاشات')).toHaveCount(0);
});

test('chained 429: two simulated providers exhaust, the third answers (failover visible in metadata)', async ({ page: p }) => {
  await scenario(p, 'chain-429');
  const seen = p.waitForResponse('**/api/recipes/generate');
  await home(p); await suggest(p);
  const body = (await (await seen).json()) as { recipes: unknown[]; metadata: { model: string; attempts: number } };
  await expect(startBtn(p)).toBeVisible();
  expect(body.metadata.attempts).toBe(3); // sim-primary 429, sim-fallback 429, mock answers
  expect(body.metadata.model).toBe('mock-fixtures');
});

test('all simulated providers down (chain-down): AI_UNAVAILABLE state, quota refunded', async ({ page: p }) => {
  await scenario(p, 'chain-down');
  await home(p); await suggest(p);
  await expect(p.getByText('حاجة غلط حصلت')).toBeVisible({ timeout: 20_000 });
  expect((await serverQuota(p)).remaining).toBe(5); // failed generation is refunded
});

test('every local image has a credit and loads', async ({ request }) => {
  // credits.json must parse and validate (the credits page fails loudly otherwise)
  const credits = JSON.parse(readFileSync('public/credits.json', 'utf8')) as { file: string; author: string; license: string; source: string }[];
  const files: string[] = [];
  const walk = (d: string) => readdirSync(d).forEach((f) => { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else files.push(q.replace(/^public\//, '')); });
  walk('public/img');
  // count is derived from the tree, never hardcoded: the invariant is 1:1 image -> credit
  expect(files.length).toBeGreaterThan(0);
  expect(credits.length).toBe(files.length);
  for (const f of files) {
    const c = credits.find((x) => x.file === f);
    expect(c, `credit for ${f}`).toBeTruthy();
    expect(c!.author.length).toBeGreaterThan(0);
    expect(c!.license).toMatch(/CC|Public/);
    expect(c!.source).toMatch(/^https:/);
  }
  for (const f of files) {
    const r = await request.get('/' + f);
    expect(r.status(), f).toBe(200);
    expect(r.headers()['content-type']).toContain('image/webp');
  }
  // no dangling entries: every credited file exists
  for (const c of credits) expect(files, c.file).toContain(c.file);
});

test('credits page renders the list, and fails loudly when credits.json is broken', async ({ page: p }) => {
  await p.goto('/credits');
  const items = p.locator('main').getByRole('listitem');
  await expect(items.first()).toBeVisible();
  expect(await items.count()).toBe(110);
  await p.route('**/credits.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{broken' }));
  await home(p);
  await p.getByRole('link', { name: 'الحقوق' }).click();
  await expect(p.getByRole('alert')).toBeVisible();
  await expect(p.getByText('قايمة الحقوق مش متاحة دلوقتي')).toBeVisible();
});

// Rewritten for one recipe per request (contract v1.2).
test('cooking mode: after the last step the finish screen shows (not a blank page)', async ({ page: p }) => {
  await home(p);
  await suggest(p);
  await startBtn(p).click();
  const next = p.getByRole('button', { name: 'التالي' });
  const m = (await p.getByText(/خطوة \d+ من \d+/).first().innerText()).match(/من (\d+)/);
  const total = Number(m![1]);
  for (let n = 1; n <= total; n++) {
    await expect(p.getByText(`خطوة ${n} من ${total}`)).toBeVisible();
    await next.click();
  }
  await expect(p.getByRole('heading', { name: 'بالهنا والشفا' })).toBeVisible();
});

test('a failed "suggest others" keeps the recipe AND shows a persistent inline message (never silent)', async ({ page: p }) => {
  await home(p); await suggest(p);
  await expect(startBtn(p)).toBeVisible();
  await p.route('**/api/recipes/generate', (r) => r.fulfill(apiError(403, 'CHALLENGE_REQUIRED')));
  await p.getByRole('button', { name: ANOTHER }).click();
  const msg = p.getByRole('alert').filter({ hasText: 'التحقق مكمّلش' });
  await expect(msg).toBeVisible();
  await p.waitForTimeout(6000); // longer than any toast: the inline message must still be there
  await expect(msg).toBeVisible();
  await expect(startBtn(p)).toBeVisible();
});

test('welcome shows once after the splash, then never again', async ({ page: p }) => {
  await p.goto('/'); await p.getByRole('button', { name: 'تخطي' }).click();
  await expect(p.getByRole('heading', { name: 'أهلاً بيك في مطبخي!' })).toBeVisible();
  await expect(p.getByText('بدون تسجيل، جرّب على طول.')).toBeVisible();
  await p.getByRole('button', { name: 'يلا نبدأ' }).click();
  await expect(p.getByRole('heading', { name: 'أهلاً بيك في مطبخي!' })).toBeHidden();
  await p.reload(); await p.getByRole('button', { name: 'تخطي' }).click({ timeout: 3000 }).catch(() => {});
  await expect(p.getByRole('button', { name: 'يلا نبدأ' })).toHaveCount(0);
});

test('offline banner appears when the connection drops and goes away when back', async ({ page: p, context }) => {
  await home(p);
  await expect(p.getByRole('status').filter({ hasText: 'مفيش نت دلوقتي' })).toHaveCount(0);
  await context.setOffline(true);
  await expect(p.getByRole('status').filter({ hasText: 'المكتبة المحلية شغالة' })).toBeVisible();
  await context.setOffline(false);
  await expect(p.getByRole('status').filter({ hasText: 'مفيش نت دلوقتي' })).toHaveCount(0);
});

for (const mode of ['خمّن الأكلة', 'مين الدخيل']) {
  test(`game: ${mode} round finishes, XP is stored, a round saves progress locally`, async ({ page: p }) => {
    await home(p);
    await p.goto('/play');
    await p.getByRole('button', { name: mode }).click();
    for (let guard = 0; guard < 60; guard++) {
      if (await p.getByRole('heading', { name: 'خلصت الجولة' }).count()) break;
      const advance = p.getByRole('button', { name: /^(التالي|خلصت الجولة)$/ });
      if (await advance.count()) { await advance.click(); continue; }
      const opts = p.locator('ul button:not([disabled])');
      await opts.first().click();
    }
    await expect(p.getByRole('heading', { name: 'خلصت الجولة' })).toBeVisible();
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('matbakhy:game:v1') ?? 'null'));
    expect(st.v).toBe(1); expect(st.stats.rounds).toBe(1); expect(st.xp).toBeGreaterThanOrEqual(0); expect(st.streak.count).toBe(1);
  });
}

// Shared round driver: answer whatever shows (guess, intruder or build cards) until the summary.
const playToSummary = async (p: Page) => {
  for (let guard = 0; guard < 90; guard++) {
    if (await p.getByRole('heading', { name: 'خلصت الجولة' }).count()) return;
    const advance = p.getByRole('button', { name: /^(التالي|خلصت الجولة)$/ });
    if (await advance.count()) { await advance.click(); continue; }
    await p.locator('ul button:not([disabled])').first().click();
  }
  throw new Error('round did not finish');
};
const closeLevelUp = async (p: Page) => { const c = p.getByRole('button', { name: 'كمّل' }); if (await c.count()) await c.click(); };

test('game: hub shows four modes; build round plays three questions and stores progress', async ({ page: p }) => {
  await home(p);
  await p.goto('/play');
  for (const m of ['خمّن الأكلة', 'مين الدخيل', 'ركّب الأكلة', 'تحدي النهارده']) await expect(p.getByRole('button', { name: m })).toBeVisible();
  await expect(p.getByText('جاهز')).toBeVisible(); // daily not played yet
  await p.getByRole('button', { name: 'ركّب الأكلة' }).click();
  await expect(p.getByText('مكونات شائعة: اختار المكونات الأساسية بس')).toBeVisible();
  await playToSummary(p);
  await expect(p.getByRole('heading', { name: 'خلصت الجولة' })).toBeVisible();
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('matbakhy:game:v1') ?? 'null'));
  expect(st.stats.rounds).toBe(1);
  expect(st.daily.done).toBe(false);
});

test('game: daily challenge pays its bonus once; a same-day replay is practice with no XP', async ({ page: p }) => {
  await home(p);
  await p.goto('/play');
  await p.getByRole('button', { name: 'تحدي النهارده' }).click();
  await playToSummary(p);
  await expect(p.getByRole('heading', { name: 'خلصت الجولة' })).toBeVisible();
  await expect(p.getByText(/مكافأة التحدي/)).toBeVisible();
  await closeLevelUp(p);
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('matbakhy:game:v1') ?? 'null'));
  expect(st.daily.done).toBe(true);
  const xpAfter = st.xp as number;
  await p.getByRole('button', { name: 'رجوع' }).click();
  await expect(p.getByText(/نتيجتك \d من 5/)).toBeVisible();
  await p.getByRole('button', { name: 'تحدي النهارده' }).click();
  await expect(p.getByText('تدريب: من غير نقاط خبرة')).toBeVisible();
  await playToSummary(p);
  await expect(p.getByText('تدريب: من غير نقاط خبرة')).toBeVisible(); // practice note on the summary too
  const st2 = await p.evaluate(() => JSON.parse(localStorage.getItem('matbakhy:game:v1') ?? 'null'));
  expect(st2.xp).toBe(xpAfter);
  expect(st2.stats.rounds).toBe(st.stats.rounds + 1);
});

test('game: badges screen shows locked cells with their condition; skins picker; progress reset from settings', async ({ page: p }) => {
  await home(p);
  await p.goto('/play');
  await p.getByRole('button', { name: 'شاراتي' }).click();
  await expect(p.getByRole('listitem').filter({ hasText: 'مقفولة' })).toHaveCount(8);
  await expect(p.getByRole('listitem', { name: /شارة|مقفولة: أول فوز — الشرط: جاوب إجابة صح/ }).first()).toBeVisible();
  await p.getByRole('button', { name: 'قفل' }).click();
  await p.getByRole('button', { name: 'لون الچاكيت' }).click();
  await expect(p.getByRole('radio', { name: 'الأخضر' })).toBeChecked();
  await expect(p.getByRole('radio', { name: /الزعفراني، يفتح في مستوى 3/ })).toBeDisabled();
  // unlock via stored progress, pick a skin, it persists
  await p.evaluate(() => { localStorage.setItem('matbakhy:game:v1', JSON.stringify({ v: 1, xp: 300, streak: { count: 0, lastDay: null }, daily: { day: null, score: 0, done: false }, badges: { 'first-win': '2026-12-02' }, skins: { owned: ['default', 'skin-3'], selected: 'default' }, seen: [], stats: { guessWins: 0, buildPerfect: 0, bestCombo: 0, rounds: 1 } })); });
  await p.reload();
  await p.getByRole('button', { name: 'لون الچاكيت' }).click();
  await p.getByRole('radio', { name: 'الزعفراني' }).click();
  expect((await p.evaluate(() => JSON.parse(localStorage.getItem('matbakhy:game:v1')!))).skins.selected).toBe('skin-3');
  await p.goto('/settings');
  await p.getByRole('button', { name: 'مسح تقدّمي' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'مسح تقدّمي' }).click();
  expect(await p.evaluate(() => localStorage.getItem('matbakhy:game:v1'))).toBeNull();
});

test('food map: six stations, reading a story marks the station and moves progress; find shows real library results or the empty state', async ({ page: p }) => {
  await home(p);
  await p.goto('/play');
  await p.getByRole('button', { name: 'خريطة الأكل المصرية' }).click();
  await expect(p.getByText('وصلت للمحطة 1 من 6')).toBeVisible();
  await expect(p.getByRole('button', { name: /المحطة \d من 6/ })).toHaveCount(6);
  await expect(p.getByText('تم الإنشاء بواسطة المهندس إبراهيم عرفات')).toBeVisible();
  await p.getByRole('button', { name: /^بورسعيد، كاساتا/ }).click();
  await p.getByRole('button', { name: 'اقرأ الحكاية' }).click();
  await expect(p.getByRole('link', { name: 'مصراوي' })).toBeVisible();
  await p.getByRole('button', { name: 'قفل' }).last().click();
  await expect(p.getByText('وصلت للمحطة 2 من 6')).toBeVisible();
  expect((await p.evaluate(() => JSON.parse(localStorage.getItem('matbakhy:game:v1')!))).map.read).toEqual(['portsaid']);
  await p.getByRole('button', { name: /^بورسعيد، كاساتا.*تمت زيارتها/ }).click();
  await p.getByRole('button', { name: 'دوّر على الأكلة' }).click();
  await expect(p.getByText('مفيش أكلة بالاسم ده في المكتبة دلوقتي.')).toBeVisible();
  await p.getByRole('button', { name: 'قفل' }).last().click();
  await p.getByRole('button', { name: /^القاهرة، كشري/ }).click();
  await p.getByRole('button', { name: 'دوّر على الأكلة' }).click();
  await expect(p.getByText(/^مكونات شائعة:/)).toBeVisible();
});

test('food map: layer-2 cards live in the station sheet (Aswan has 3, Cairo has none)', async ({ page: p }) => {
  await home(p);
  await p.goto('/play');
  await p.getByRole('button', { name: 'خريطة الأكل المصرية' }).click();
  await p.getByRole('button', { name: /^أسوان، نشّابي/ }).click();
  await p.getByRole('button', { name: 'اقرأ الحكاية' }).click();
  await expect(p.getByText('أكلات تانية من المحافظة', { exact: true })).toBeVisible();
  await expect(p.getByRole('listitem').filter({ hasText: /^(فتة نوبية|كابد|آبريه)/ })).toHaveCount(3);
  await p.getByRole('button', { name: 'قفل' }).last().click();
  await p.getByRole('button', { name: /^القاهرة، كشري/ }).click();
  await p.getByRole('button', { name: 'اقرأ الحكاية' }).click();
  await expect(p.getByText('أكلات تانية من المحافظة', { exact: true })).toHaveCount(0);
});

test('cooking: each step shows spot art, steam is present, glow only while a timer runs', async ({ page: p }) => {
  await home(p); await suggest(p);
  await startBtn(p).click();
  await expect(p.locator('svg use[href^="/art/cook/hands-sprite.svg#h-"]').first()).toBeAttached();
  await expect(p.locator('.steamFX i')).toHaveCount(3);
  await expect(p.locator('.cookFX.is-on')).toHaveCount(0);
  let timed = false;
  for (let g = 0; g < 12 && !timed; g++) {
    if (await p.getByRole('timer').count()) { timed = true; break; }
    const nx = p.getByRole('button', { name: /^(التالي|الخطوة الجاية)/ }); if (await nx.count()) await nx.click(); else break;
  }
  if (timed) {
    await p.getByRole('button', { name: /ابدأ|شغّل|ابدأ العد/ }).first().click().catch(() => {});
    await expect(p.locator('.cookFX.is-on')).toHaveCount(1);
  }
});

test('home: daily tip card sits under the day dish and shows its label', async ({ page: p }) => {
  await home(p);
  const card = p.getByTestId('daily-tip');
  await expect(card).toBeVisible();
  await expect(card.getByRole('heading', { name: 'نصيحة اليوم' })).toBeVisible();
  // source-ful tips deliberately show no source line in the UI; a source-less tip shows its own label.
  // So: the card carries real tip text, and never leaks a URL or a «المصدر:» line.
  const tipText = (await card.innerText()).trim();
  expect(tipText.length).toBeGreaterThan(20);
  expect(tipText).not.toContain('http');
  expect(tipText).not.toContain('المصدر:');
});

test('home: the rights link is at least 44px tall and 12px text', async ({ page: p }) => {
  await home(p);
  const l = p.getByRole('link', { name: 'الحقوق' }).first();
  await l.scrollIntoViewIfNeeded();
  const b = (await l.boundingBox())!;
  expect(b.height).toBeGreaterThanOrEqual(44); expect(b.width).toBeGreaterThanOrEqual(44);
  expect(await l.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(12);
});
