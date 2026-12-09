import { expect, test, type Page } from '@playwright/test';
import { recipe } from '../helpers/fixtures';
import { skipIntro } from '../helpers/intro';

/**
 * Ibrahim 2026-12-07 (via main): when the server answers CHALLENGE_REQUIRED the screen says the check is what stopped it,
 * offers one «حاول تاني» button that re-sends the same words, and shows a wait while it runs. The daily allowance keeps its
 * own line and never borrows the challenge's words.
 */
const quota = { limit: 3, used: 1, remaining: 2, resetAt: Date.now() + 3_600_000 };

async function missScreen(p: Page) {
  await p.route('**/api/health', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, dishAI: true }) }));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('/'); await skipIntro(p);
  await p.getByTestId('dish-launch').click();
  await expect(p.getByTestId('dish-search')).toBeVisible();
  await p.getByRole('searchbox').fill('سوشي سالمون');
  const miss = p.getByTestId('dish-miss');
  await expect(miss).toBeVisible();
  await miss.getByRole('button', { name: 'مش دول؟ دوس هنا' }).click();
  await p.getByTestId('dish-describe-box').locator('textarea').fill('سوشي بالسالمون والأفوكادو');
}

test('a failed human check says so, and one retry re-sends the same words', async ({ page: p }) => {
  await missScreen(p);
  const bodies: Array<Record<string, unknown>> = [];
  let calls = 0;
  await p.route('**/api/recipes/generate', async (r) => {
    calls++;
    bodies.push(r.request().postDataJSON() as Record<string, unknown>);
    if (calls === 1) {
      await r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { code: 'CHALLENGE_REQUIRED', message: 'التحقق مكمّلش.', requestId: 'r', hint: 'جرّب تاني' } }) });
      return;
    }
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recipes: [{ ...recipe({ name: 'سوشي سالمون' }), id: 'ai-1', aiPrepared: true }], metadata: { model: 'x', attempts: 1, requestId: 'r' }, quota }) });
  });
  await p.getByRole('button', { name: 'ابعت' }).click();
  const panel = p.getByTestId('dish-challenge');
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(panel).toHaveText(/محتاجين نتأكد إنك مش روبوت\. دوس حاول تاني/);
  // the generic failure line must not be what the cook reads for a failed check
  await expect(p.getByText('سندس مقدرتش تجهّزها دلوقتي. جرّب تاني بعد شوية.')).toHaveCount(0);
  await expect(p.getByTestId('dish-quota-note')).toHaveCount(0);
  const retry = panel.getByRole('button', { name: 'حاول تاني' });
  await expect(retry).toBeVisible();
  const b = (await retry.boundingBox())!;
  expect(b.height).toBeGreaterThanOrEqual(44);
  await retry.click();
  // the same words go again without the cook typing anything
  await expect(p).toHaveURL(/\/cook\//, { timeout: 20_000 });
  expect(calls).toBe(2);
  expect(bodies[1]).toMatchObject({ mode: 'dish', dishDescription: 'سوشي بالسالمون والأفوكادو' });
  expect(bodies[1]).toEqual(bodies[0]);
});

test('the daily allowance keeps its own line and never shows the challenge text', async ({ page: p }) => {
  await missScreen(p);
  await p.route('**/api/recipes/generate', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x', requestId: 'r', reason: 'DEVICE_DAILY' }, quota: { ...quota, used: 3, remaining: 0 } }) }));
  await p.getByRole('button', { name: 'ابعت' }).click();
  await expect(p.getByTestId('dish-quota-note')).toBeVisible({ timeout: 15_000 });
  await expect(p.getByTestId('dish-quota-note')).toHaveText('الاقتراحات الذكية مش متاحة دلوقتي، بس نتايج المكتبة زي ما هي.');
  await expect(p.getByTestId('dish-challenge')).toHaveCount(0);
});

test('a failed Sundus round keeps the arrow on the stove and offers «حاول تاني»', async ({ page: p }) => {
  test.setTimeout(70_000);
  const mk = (name: string) => ({ ...recipe({ name }), id: `id-${name}`, matchStatus: 'fully_matched' });
  let calls = 0;
  // the phone has no library cache: the press cannot be covered by a dish already in hand, so the failed check is what shows
  await p.route('**/library/index.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await p.route('**/api/health', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, dishAI: true }) }));
  await p.route('**/api/recipes/generate', async (r) => {
    calls++;
    if (calls === 1) {
      // one page, and the library says it has nothing more: the same arrow is now the Sundus offer
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recipes: [mk('طبق أول'), mk('طبق تاني'), mk('طبق تالت')], metadata: { model: 'library', attempts: 1, requestId: 'r', libraryExhausted: true }, quota }) });
      return;
    }
    // the Sundus round is where the human check stops it
    await r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { code: 'CHALLENGE_REQUIRED', message: 'x', requestId: 'r' } }) });
  });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('/'); await skipIntro(p);
  await p.getByRole('radio', { name: 'غداء' }).click();
  await p.getByRole('button', { name: 'فراخ', exact: true }).click({ timeout: 15_000 });
  await p.getByRole('button', { name: /كمّل/ }).click();
  await p.getByRole('button', { name: /يلا نشوف/ }).click();
  await expect(p.locator('.dish').first()).toBeVisible({ timeout: 20_000 });
  const sundus = p.getByRole('button', { name: 'لو دول مش عاجبينك، سندس هتعمل لك حاجة' });
  await expect(sundus).toBeVisible({ timeout: 20_000 });
  // the round hits the human check: the arrow stays, says «حاول تاني», and the line above it says why
  await sundus.click();
  const retry = p.getByRole('button', { name: 'حاول تاني' });
  await expect(retry).toBeVisible({ timeout: 20_000 });
  await expect(p.getByTestId('swap-line')).toHaveText('محتاجين نتأكد إنك مش روبوت. دوس حاول تاني');
  await expect(p.getByText('مفيش غير دول')).toHaveCount(0);
  // it sits where the arrow sits and stays a thumb-sized target
  const box = (await retry.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  // Ibrahim 2026-12-07: the retry re-sends once. A SECOND failure ends the asking for this session - no «حاول تاني», the
  // stove says «مش قادر أتأكد منك دلوقتي» with «جرّب تاني بعد شوية» and «ابحث عن أكلة» instead. This is the one expectation
  // that changed with that decision: before it, the arrow kept saying «حاول تاني» after any number of failures.
  const before = calls;
  await retry.click();
  await expect.poll(() => calls, { timeout: 20_000 }).toBeGreaterThan(before);
  const blocked = p.getByTestId('challenge-blocked');
  await expect(blocked).toBeVisible({ timeout: 20_000 });
  await expect(blocked).toContainText('مش قادر أتأكد منك دلوقتي');
  await expect(blocked).toContainText('جرّب تاني بعد شوية');
  await expect(p.getByRole('button', { name: 'ابحث عن أكلة' })).toBeVisible();
  await expect(p.getByRole('button', { name: 'حاول تاني' })).toHaveCount(0);
  // «ابحث عن أكلة» opens the dish search on the home screen (?search=1), which is the way forward the message promises
  await p.getByRole('button', { name: 'ابحث عن أكلة' }).click();
  // the search opens on arrival: the sheet is on screen with its box ready for the dish name
  await expect(p.getByTestId('dish-search')).toBeVisible({ timeout: 20_000 });
  await expect(p.getByRole('searchbox')).toBeFocused();
});

test('the daily allowance on the stove keeps the arrow and says the allowance is done', async ({ page: p }) => {
  const mk = (name: string) => ({ ...recipe({ name }), id: `id-${name}`, matchStatus: 'fully_matched' });
  let calls = 0;
  await p.route('**/library/index.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await p.route('**/api/health', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, dishAI: true }) }));
  await p.route('**/api/recipes/generate', async (r) => {
    calls++;
    if (calls === 1) {
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recipes: [mk('طبق أول'), mk('طبق تاني'), mk('طبق تالت')], metadata: { model: 'library', attempts: 1, requestId: 'r', libraryExhausted: true }, quota }) });
      return;
    }
    // the allowance is what stopped this round, not the check: a slow answer so the wait is on screen for a moment
    await new Promise((res) => setTimeout(res, 800));
    await r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x', requestId: 'r', reason: 'DEVICE_DAILY' }, quota: { ...quota, used: 3, remaining: 0 } }) });
  });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('/'); await skipIntro(p);
  await p.getByRole('radio', { name: 'غداء' }).click();
  await p.getByRole('button', { name: 'فراخ', exact: true }).click({ timeout: 15_000 });
  await p.getByRole('button', { name: /كمّل/ }).click();
  await p.getByRole('button', { name: /يلا نشوف/ }).click();
  await expect(p.locator('.dish').first()).toBeVisible({ timeout: 20_000 });
  await p.getByRole('button', { name: 'لو دول مش عاجبينك، سندس هتعمل لك حاجة' }).click();
  // a visible loading indicator while the round runs, not only a text change
  await expect(p.getByTestId('swap-busy')).toBeVisible({ timeout: 5_000 });
  // then the allowance's own line, never the check's words, and the arrow stays
  await expect(p.getByTestId('swap-line')).toHaveText('اقتراحات النهارده خلصت، وبعد نص الليل بترجع من الأول.');
  await expect(p.getByText('محتاجين نتأكد إنك مش روبوت. دوس حاول تاني')).toHaveCount(0);
  const arrow = p.getByRole('button', { name: 'حاول تاني' });
  await expect(arrow).toBeVisible();
  const box = (await arrow.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect(p.getByTestId('swap-busy')).toHaveCount(0);
});
