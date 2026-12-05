import { expect, test, type Page } from '@playwright/test';
import { recipe } from '../helpers/fixtures';

/** Stage 7 (main 2026-12-05): the economy chip end to end on the phone UI. The API is mocked so the test measures the
 *  client path that matters: with «اقتصادية» on, a dish that is not economy must never reach the stove, and a dish that
 *  is economy must be served. eg-029 (كبدة فراخ) is economy in tags.json; af-001 is not. */
const quota = { limit: 5, used: 1, remaining: 4, resetAt: Date.now() + 3_600_000 };
const eco = { ...recipe({ name: 'كبدة فراخ', description: 'كبدة فراخ متبلة على الطريقة الإسكندراني.' }), id: 'eg-029', totalTimeMinutes: 35 };
const rich = { ...recipe({ name: 'مافيه', description: 'يخنة فراخ بزبدة الفول السوداني والطماطم.' }), id: 'af-001', totalTimeMinutes: 75 };

async function toStove(p: Page, prefs: string[], dishes: unknown[]) {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.route('**/api/recipes/generate', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recipes: dishes, metadata: { model: 'library', attempts: 0, requestId: 'r' }, quota }) }));
  await p.goto('/fridge');
  await p.getByText('تخطّي', { exact: true }).click({ timeout: 6000 }).catch(() => {});
  await p.getByRole('button', { name: 'غدا' }).click();
  for (const ing of ['فراخ', 'بصل', 'طماطم']) await p.getByRole('button', { name: ing, exact: true }).first().click();
  for (const label of prefs) await p.getByRole('button', { name: label, exact: true }).click();
  await p.getByRole('button', { name: 'كمّل', exact: true }).click().catch(async () => { await p.getByRole('button', { name: 'يلا نشوف هنعمل إيه' }).click(); });
  await p.waitForURL(/\/stove/, { timeout: 20_000 });
  await expect(p.locator('.stove-stage .dish').first()).toBeVisible({ timeout: 15_000 });
}

test('economy on: only the economy dish reaches the stove, and the time is on the card', async ({ page }) => {
  await toStove(page, ['اقتصادية'], [rich, eco]);
  const names = await page.locator('.stove-stage .dish .nm').allTextContents();
  expect(names.join(' ')).toContain('كبدة');
  expect(names.join(' ')).not.toContain('مافيه');
  const times = await page.getByTestId('card-time').allTextContents();
  expect(times.length).toBeGreaterThan(0);
  expect(times[0]).toMatch(/دقيقة|ساعة/);
  expect(await page.locator('.stove-stage').innerText()).not.toMatch(/جنيه|ج\.م|EGP|\$/);
});

test('no chip: both dishes are served, so the filter is what removed one', async ({ page }) => {
  await toStove(page, [], [rich, eco]);
  const names = await page.locator('.stove-stage .dish .nm').allTextContents();
  expect(names.join(' ')).toContain('كبدة');
  expect(names.join(' ')).toContain('مافيه');
});
