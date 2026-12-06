import { expect, test, type Page } from '@playwright/test';
import { recipe } from '../helpers/fixtures';
import { skipIntro } from '../helpers/intro';
// Dish-by-name search on Home (main 2026-12-03): offline matching, typo, miss screen, AI only on tap.
const SHOTS = process.env.SHOTS ?? '';
const shot = async (p: Page, n: string) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
const quota = { limit: 5, used: 1, remaining: 4, resetAt: Date.now() + 3_600_000 };
async function home(p: Page) {
  // the AI button is gated by the server's own answer (/api/health -> {dishAI:true}), read once per session. The
  // preview build has no Functions, so the gate has to be stubbed here or the button can never appear (main 2026-12-05).
  await p.route('**/api/health', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, dishAI: true }) }));
  await p.setViewportSize({ width: 412, height: 860 });
  await p.goto('/'); await skipIntro(p);
  await expect(p.getByTestId('dish-launch')).toBeVisible({ timeout: 15_000 });
  const ly = (await p.getByTestId('dish-launch').boundingBox())!;
  const my = (await p.getByRole('radio', { name: 'غداء' }).boundingBox())!.y;
  expect(ly.y + ly.height).toBeLessThanOrEqual(my); expect(ly.height).toBeGreaterThanOrEqual(44);
  await shot(p, '0-home');
  await p.getByTestId('dish-launch').click();
  await expect(p.getByTestId('dish-search')).toBeVisible();
}
test('search sits above the meal buttons, finds a dish, opens it', async ({ page }) => {
  await home(page);
  const box = page.getByRole('searchbox');
  await shot(page, '1-home');
  await box.fill('كشري');
  await expect(page.getByRole('button', { name: 'كشري', exact: true })).toBeVisible();
  await shot(page, '2-search');
  await box.fill('الكشرى');
  await expect(page.getByRole('button', { name: 'كشري', exact: true })).toBeVisible();
  await box.fill('ملوخيه بالفراخ');
  await expect(page.getByRole('button', { name: 'ملوخية بالفراخ' })).toBeVisible();
  await box.fill('ملوخيه بلفراخ');
  await expect(page.getByRole('button', { name: 'ملوخية بالفراخ' })).toBeVisible();
  await shot(page, '3-typo');
  const row = await page.getByRole('button', { name: 'ملوخية بالفراخ' }).boundingBox();
  expect(row!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: 'ملوخية بالفراخ' }).click();
  await expect(page).toHaveURL(/\/cook\//, { timeout: 15_000 });
});
test('works with the network off', async ({ page, context }) => {
  await home(page);
  await page.getByRole('searchbox').fill('كشري'); // index loaded online once
  await expect(page.getByRole('button', { name: 'كشري', exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('searchbox').fill('مسقعه');
  await expect(page.getByRole('button', { name: 'مسقعة', exact: true })).toBeVisible();
  await page.getByRole('searchbox').fill('باذنجان بلصلصه');
  await expect(page.getByRole('button', { name: /باذنجان بالصلصة/ }).first()).toBeVisible();
  await shot(page, '5-offline');
});
test('a miss shows closest names, no AI call until the tap, then opens the AI dish', async ({ page }) => {
  await home(page);
  const calls: unknown[] = [];
  await page.route('**/api/recipes/generate', async (r) => {
    calls.push(r.request().postDataJSON());
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recipes: [{ ...recipe({ name: 'سوشي سالمون' }), id: 'ai-1', aiPrepared: true }], metadata: { model: 'x', attempts: 1, requestId: 'r' }, quota }) });
  });
  await page.getByRole('searchbox').fill('سوشي سالمون');
  const miss = page.getByTestId('dish-miss');
  await expect(miss).toBeVisible();
  await expect(miss.getByText('مش دول؟ دوس هنا')).toBeVisible(); // main 2026-12-06 (Ibrahim): the one line, verbatim
  await expect(miss.getByRole('button', { name: 'دوّر بالمكونات اللي عندك' })).toBeVisible();
  await miss.scrollIntoViewIfNeeded();
  await shot(page, '4-miss');
  await page.waitForTimeout(600);
  expect(calls.length).toBe(0); // typing never spends quota
  await miss.getByRole('button', { name: 'مش دول؟ دوس هنا' }).click();
  // the line opens one box; what she writes there is what Sundus cooks from (main 2026-12-06)
  await page.getByTestId('dish-describe-box').locator('textarea').fill('سوشي بالسالمون والأفوكادو');
  await page.getByRole('button', { name: 'ابعت' }).click();
  await expect(page).toHaveURL(/\/cook\//, { timeout: 15_000 });
  expect(calls.length).toBe(1);
  expect(calls[0]).toMatchObject({ mode: 'dish', dishName: 'سوشي سالمون', dishDescription: 'سوشي بالسالمون والأفوكادو', count: 1 });
});
test('quota out shows one inline line under the search box, not a dialog', async ({ page }) => {
  await home(page);
  await page.route('**/api/recipes/generate', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x', requestId: 'r', reason: 'GLOBAL_DAILY' }, quota }) }));
  await page.getByRole('searchbox').fill('سوشي سالمون');
  await page.getByRole('button', { name: 'مش دول؟ دوس هنا' }).click();
  await page.getByTestId('dish-describe-box').locator('textarea').fill('سوشي بالسالمون');
  await page.getByRole('button', { name: 'ابعت' }).click();
  // the copy moved on (main 2026-12-05): the miss screen now names the reset, not just the limit
  // main 2026-12-05: one short line in the search area, nothing blocking, nothing to dismiss
  const note = page.getByTestId('dish-quota-note');
  await expect(note).toBeVisible();
  await expect(note).toHaveText('الاقتراحات الذكية مش متاحة دلوقتي، بس نتايج المكتبة زي ما هي.');
  // the search keeps working: the library is still there, and the line goes on the next successful request
  await page.getByRole('searchbox').fill('كشري');
  await page.getByRole('button', { name: 'كشري', exact: true }).click();
  await expect(page).toHaveURL(/\/cook\//, { timeout: 15_000 });
});
test('reminder picker is a 12-hour clock with ص/م', async ({ page, context }) => {
  // un-skipped: the reminder section is gated by pushIsLive() (GET /api/push/key says enabled). The preview build has no
  // Functions, so this test answers that one request with the REAL key handler, flag on and a generated VAPID key.
  const { webcrypto } = await import('node:crypto');
  const { onRequestGet: getKey } = await import('../../functions/api/push/key');
  const { memKv } = await import('../helpers/kv');
  const k = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const j = await webcrypto.subtle.exportKey('jwk', k.privateKey);
  const env = { APP_ENV: 'test', REMINDERS_PUSH: '1', IP_SALT: 's', VAPID_PRIVATE_JWK: JSON.stringify({ kty: 'EC', crv: 'P-256', x: j.x, y: j.y, d: j.d }), QUOTA_KV: memKv() } as never;
  await page.route('**/api/push/key', async (r) => {
    const res = await getKey({ request: new Request(r.request().url(), { headers: { origin: 'http://127.0.0.1:4176' } }), env });
    await r.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
  });
  await context.grantPermissions(['notifications']);
  await page.setViewportSize({ width: 412, height: 860 });
  await page.addInitScript(() => localStorage.setItem('matbakhy:reminder:v1', JSON.stringify({ enabled: true, times: { breakfast: '08:00', lunch: '14:00', dinner: '20:00' } })));
  await page.goto('/'); await skipIntro(page);
  await page.getByRole('button', { name: 'الإعدادات' }).first().click();
  const hours = page.getByLabel('الوقت، عشاء: الساعة');
  await expect(hours).toBeVisible({ timeout: 10_000 });
  const opts = await hours.locator('option').allInnerTexts();
  expect(opts.sort((a, b) => Number(a) - Number(b))).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
  await expect(hours).toHaveValue('8');
  await expect(page.getByLabel('الوقت، عشاء: ص أو م')).toHaveValue('pm');
  await page.getByLabel('الوقت، عشاء: ص أو م').selectOption('am');
  await page.getByLabel('الوقت، عشاء: الساعة').selectOption('9');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('matbakhy:reminder:v1')!).times.dinner)).toBe('09:00');
  const sec = page.locator('section[aria-labelledby="u-rem"]');
  await sec.scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
  if (SHOTS) await sec.screenshot({ path: `${SHOTS}/6-timepicker.png` });
});
