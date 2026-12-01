import { expect, test, type Page } from '@playwright/test';

// Full recipe-experience journey against the real function handler + mock provider (x-mock-scenario
// switches scenarios; the preview middleware only honors it in APP_ENV=test).

const chip = (p: Page, name: string) => p.getByTestId('catalog').getByRole('button', { name, exact: true });

async function selectThreeAndGenerate(page: Page) {
  await page.goto('/ingredients');
  await chip(page, 'فراخ').click();
  await chip(page, 'رز').click();
  await chip(page, 'بصل').click();
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
  await expect(page).toHaveURL(/\/results/);
  await expect(page.getByTestId('recipe-card')).toHaveCount(3);
}

const cardNames = (page: Page) => page.locator('[data-testid=recipe-card] h3').allTextContents();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(60_000); // rate-limit journey does six generations
  await page.request.get('/api/__test-reset'); // wipe quota + circuit-breaker state between tests
});

test('full journey: select -> generate -> detail -> scale -> checklist -> cook -> favorite -> reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('quota-pill')).toHaveText(/5 من 5/);

  await selectThreeAndGenerate(page);
  await expect(page.getByTestId('quota-pill')).toHaveText(/4 من 5/);
  const names = await cardNames(page);
  expect(names[0]).toBe('فراخ مع رز');

  // detail
  await page.getByRole('link', { name: /فراخ مع رز/ }).first().click();
  await expect(page).toHaveURL(/\/recipe\//);
  await expect(page.getByTestId('ingredients-list')).toContainText('200 جرام');
  // scale 2 -> 4 servings doubles quantities
  await page.getByRole('button', { name: 'زوّد' }).click();
  await page.getByRole('button', { name: 'زوّد' }).click();
  await expect(page.getByTestId('ingredients-list')).toContainText('400 جرام');
  // checklist persists
  const firstBox = page.getByTestId('ingredients-list').getByRole('checkbox').first();
  await firstBox.check();
  // favorite persists
  await page.getByTestId('fav-toggle').click();
  await expect(page.getByText('اتحفظت في المفضلة')).toBeVisible();
  await page.reload();
  await expect(firstBox).toBeChecked();
  await expect(page.getByTestId('fav-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('ingredients-list')).toContainText('200 جرام'); // servings control is local, resets on reload

  // cooking mode
  await page.getByTestId('start-cook').click();
  await expect(page).toHaveURL(/\/cook\//);
  await expect(page.getByTestId('cook-progress')).toHaveText('خطوة 1 من 2');
  await expect(page.getByTestId('cook-step')).toContainText('قطّعه');
  await expect(page.getByTestId('step-timer')).toContainText('05:00');
  await page.getByTestId('cook-next').click();
  await expect(page.getByTestId('cook-progress')).toHaveText('خطوة 2 من 2');
  await page.reload(); // resume at the same step
  await expect(page.getByTestId('cook-progress')).toHaveText('خطوة 2 من 2');
  await page.getByTestId('cook-finish').click();
  await expect(page.getByText('بالهنا والشفا!')).toBeVisible();

  // results survive reload (session restore, no new generation)
  await page.goto('/results');
  await expect(page.getByTestId('recipe-card')).toHaveCount(3);
  expect(await cardNames(page)).toEqual(names);
  await expect(page.getByTestId('quota-pill')).toHaveText(/4 من 5/);
});

test('swap one: only that card changes, the other two stay', async ({ page }) => {
  await selectThreeAndGenerate(page);
  const before = await cardNames(page);
  const cards = page.getByTestId('recipe-card');
  await cards.first().getByTestId('swap-btn').click();
  await expect(page.getByTestId('card-swapping')).toHaveCount(1);
  await expect(page.getByTestId('card-swapping')).toHaveCount(0);
  const after = await cardNames(page);
  expect(after[0]).not.toBe(before[0]);
  expect(after[1]).toBe(before[1]);
  expect(after[2]).toBe(before[2]);
  await expect(page.getByTestId('quota-pill')).toHaveText(/3 من 5/); // swap counts as one generation
});

test('suggest others keeps the setup and brings three new names', async ({ page }) => {
  await selectThreeAndGenerate(page);
  const before = await cardNames(page);
  await page.getByTestId('suggest-others').click();
  await expect(page.getByTestId('recipe-card')).toHaveCount(3);
  const after = await cardNames(page);
  for (const n of after) expect(before).not.toContain(n);
});

test('error and retry: malformed backend -> honest error, retry recovers', async ({ page }) => {
  let scenario = 'malformed';
  await page.route('**/api/recipes/generate', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-mock-scenario': scenario } }),
  );
  await page.goto('/ingredients');
  await chip(page, 'فراخ').click();
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
  await expect(page.getByText('الخدمة مش متاحة دلوقتي')).toBeVisible();
  scenario = 'valid';
  await page.getByRole('button', { name: 'جرّب تاني' }).click();
  await expect(page.getByTestId('recipe-card')).toHaveCount(3);
});

test('empty result: honest no-recipes state with actions', async ({ page }) => {
  await page.route('**/api/recipes/generate', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-mock-scenario': 'empty' } }),
  );
  await page.goto('/ingredients');
  await chip(page, 'فراخ').click();
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
  await expect(page.getByText('مفيش أكلات مناسبة')).toBeVisible();
  await expect(page.getByRole('link', { name: 'ضيف مكوّن' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'عدّل الشروط' })).toBeVisible();
});

test('timeout: provider hanging past the budget -> timeout state', async ({ page }) => {
  await page.route('**/api/recipes/generate', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-mock-scenario': 'timeout' } }),
  );
  await page.goto('/ingredients');
  await chip(page, 'فراخ').click();
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
  await expect(page.getByText('الرد اتأخر أوي')).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('button', { name: 'جرّب تاني' })).toBeVisible();
});

test('daily quota: after 5 generations the counter hits 0 and the day is over', async ({ page }) => {
  await selectThreeAndGenerate(page); // 1
  for (let i = 0; i < 4; i++) {
    await page.getByTestId('suggest-others').click();
    await expect(page.getByTestId('recipe-card')).toHaveCount(3);
  }
  await expect(page.getByTestId('quota-pill')).toHaveText(/0 من 5/);
  await page.getByTestId('suggest-others').click();
  await expect(page.getByText('خلّصت اقتراحات النهارده')).toBeVisible();
  await expect(page.getByTestId('quota-pill')).toHaveText(/0 من 5/);
  await expect(page.getByRole('link', { name: 'وصفاتي المحفوظة' })).toBeVisible();
});
