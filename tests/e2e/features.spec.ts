import { expect, test, type Page } from '@playwright/test';

// Phase 5 features: favorites, history, settings (pantry / clear-all), share clipboard fallback.

const chip = (p: Page, name: string) => p.getByTestId('catalog').getByRole('button', { name, exact: true });

async function generate(page: Page) {
  await page.goto('/ingredients');
  await chip(page, 'فراخ').click();
  await chip(page, 'رز').click();
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
  await expect(page.getByTestId('recipe-card')).toHaveCount(3);
}

test.beforeEach(async ({ page }) => {
  await page.request.get('/api/__test-reset');
});

test('favorites: save from a card, open from المفضلة, remove, empty state', async ({ page }) => {
  await generate(page);
  await page.getByTestId('recipe-card').first().getByTestId('fav-toggle').click();
  await expect(page.getByText('اتحفظت في المفضلة')).toBeVisible();
  await page.goto('/favorites');
  await expect(page.getByTestId('favorites-list')).toContainText('فراخ مع رز');
  await page.reload();
  await expect(page.getByTestId('favorites-list')).toContainText('فراخ مع رز'); // persisted
  await page.getByRole('link', { name: /فراخ مع رز/ }).click();
  await expect(page).toHaveURL(/\/recipe\//);
  await expect(page.getByTestId('ingredients-list')).toContainText('200 جرام'); // full recipe stored, opens offline-capable
  await page.getByTestId('fav-toggle').click(); // unfav from detail
  await page.goto('/favorites');
  await expect(page.getByText('لسه ماحفظتش أكلة')).toBeVisible();
  await expect(page.getByRole('link', { name: 'اختار مكونات' })).toBeVisible();
});

test('history: opened recipes grouped under اليوم, survive reload, delete one, clear all', async ({ page }) => {
  await generate(page);
  await page.getByRole('link', { name: /فراخ مع رز/ }).first().click();
  await expect(page.getByTestId('ingredients-list')).toBeVisible();
  await page.goto('/history');
  await expect(page.getByRole('heading', { name: 'اليوم' })).toBeVisible();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId('history-row')).toHaveCount(1); // persisted
  // open another recipe -> two rows
  await page.goto('/results');
  await page.getByRole('link', { name: /فراخ بالصلصة/ }).first().click();
  await expect(page.getByTestId('ingredients-list')).toBeVisible();
  await page.goto('/history');
  await expect(page.getByTestId('history-row')).toHaveCount(2);
  // delete one
  await page.getByTestId('history-row').first().getByTestId('history-remove').click();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  // clear all (two-step)
  await page.getByTestId('history-clear').click();
  await page.getByTestId('history-clear-confirm').click();
  await expect(page.getByText('لسه مافتحتش وصفات')).toBeVisible();
});

test('settings: pantry toggle persists and reaches the request; clear-all wipes everything', async ({ page }) => {
  await page.goto('/settings');
  const salt = page.getByTestId('pantry-salt');
  await expect(salt).toHaveAttribute('aria-pressed', 'true');
  await salt.click();
  await expect(salt).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(page.getByTestId('pantry-salt')).toHaveAttribute('aria-pressed', 'false'); // persisted
  // generation without salt: mock must not include it in recipes
  await generate(page);
  await page.getByRole('link', { name: /فراخ مع رز/ }).first().click();
  await expect(page.getByTestId('ingredients-list')).not.toContainText('ملح');
  await expect(page.getByTestId('ingredients-list')).toContainText('زيت');
  // restore salt, then clear all data
  await page.goto('/settings');
  await page.getByTestId('pantry-salt').click();
  await page.getByTestId('fav-toggle').count(); // no-op sanity
  await page.getByTestId('settings-clear-all').click();
  await page.getByTestId('settings-clear-all-confirm').click();
  await expect(page.getByText('كل البيانات اتمسحت')).toBeVisible();
  await expect(page.getByTestId('pantry-salt')).toHaveAttribute('aria-pressed', 'true'); // defaults restored
  await page.goto('/favorites');
  await expect(page.getByText('لسه ماحفظتش أكلة')).toBeVisible();
  await page.goto('/history');
  await expect(page.getByText('لسه مافتحتش وصفات')).toBeVisible();
});

test('settings: usual ingredients shown and cleared', async ({ page }) => {
  await page.goto('/ingredients');
  await chip(page, 'فراخ').click();
  await chip(page, 'بصل').click();
  const trayB = page.getByTestId('tray').getByRole('button', { name: 'عرض الكل' });
  if (await trayB.count()) await trayB.click();
  await page.getByTestId('tray').getByRole('button', { name: 'احفظها كمكوناتي المعتادة' }).click();
  await page.goto('/settings');
  await expect(page.getByTestId('usual-section')).toContainText('فراخ');
  await expect(page.getByTestId('usual-section')).toContainText('بصل');
  await page.getByTestId('usual-clear').click();
  await expect(page.getByTestId('usual-section')).toContainText('لسه ماحفظتش مكونات معتادة');
});

test('share: clipboard fallback copies and toasts (no Web Share API on desktop)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await generate(page);
  await page.getByRole('link', { name: /فراخ مع رز/ }).first().click();
  await expect(page.getByTestId('ingredients-list')).toBeVisible();
  await page.getByRole('button', { name: 'شارك الوصفة' }).click();
  await expect(page.getByText('الوصفة اتنسخت، ابعتها لحد يجرّبها')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('فراخ مع رز');
  expect(text).toContain('المكونات:');
  expect(text).toContain('200 جرام');
  expect(text).toContain('الخطوات:');
  expect(text).not.toContain('http'); // never an invented URL
});

test('privacy page is linked from settings and states the facts', async ({ page }) => {
  await page.goto('/settings');
  await page.getByTestId('privacy-link').click();
  await expect(page).toHaveURL(/\/privacy/);
  await expect(page.getByRole('heading', { name: 'الخصوصية' })).toBeVisible();
  await expect(page.locator('main')).toContainText('مفيش حسابات');
  await expect(page.locator('main')).toContainText('بصمة مشفّرة');
  await expect(page.locator('main')).not.toContainText('Gemini'); // provider-agnostic wording
});
