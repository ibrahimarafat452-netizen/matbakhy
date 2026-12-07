import { expect, test, type Page } from '@playwright/test';
import { recipe } from '../helpers/fixtures';

/** Stage 7 (main 2026-12-05): the economy chip end to end on the phone UI, with POST /api/recipes/generate mocked.
 *  The mock answers the exact path the app calls and behaves like the function does (it honours `preferences.economy`),
 *  so the test measures the real client path: what the phone sends, what it renders, and the screen's own chip guard.
 *  The economy dish is eg-070 شوربة فراخ: essG {'chicken': 100} only, so the screen's guard (economyOk, which requires every
 *  expensive essential to be one the cook picked and inside its limit) passes it for this kitchen of فراخ/بصل/طماطم.
 *  It was ar-021 مندي دجاج at 90 g until 2026-12-07, when Ibrahim removed the 0.6 / 0.54 yield factors and the same dish
 *  came out at 150 g - still a fine dish, no longer an economy one. wd-049 was tried next and failed the guard for a real
 *  reason: its essG carries 0.8 g of fish, which this kitchen never picked. The rule did not move; the fixture did.
 *  Ibrahim 2026-12-07: the chip is
 *  «بالنسبة لك» with the cap enforced, so the old fixture eg-029 كبدة فراخ (liver 125 g) is NOT economy any more - the
 *  screen's guard drops it, which is why this test now uses a dish that really is. af-001 (beef 125 g) is not. */
const quota = { limit: 5, used: 1, remaining: 4, resetAt: Date.now() + 3_600_000 };
const eco = { ...recipe({ name: 'شوربة فراخ', description: 'شوربة فراخ بالخضار والشعرية.' }), id: 'eg-070', totalTimeMinutes: 35 };
const rich = { ...recipe({ name: 'مافيه', description: 'يخنة فراخ بزبدة الفول السوداني والطماطم.' }), id: 'af-001', totalTimeMinutes: 75 };

type Seen = { economy?: boolean; bodies: Array<{ preferences?: { economy?: boolean } }> };

async function toStove(p: Page, prefs: string[], dishes: unknown[], opts: { ignoreFilter?: boolean } = {}): Promise<Seen> {
  const seen: Seen = { bodies: [] };
  await p.setViewportSize({ width: 390, height: 844 });
  await p.route('**/api/recipes/generate', (r) => {
    const body = (r.request().postDataJSON() ?? {}) as { preferences?: { economy?: boolean } };
    seen.bodies.push(body);
    const ecoOn = body.preferences?.economy === true;
    seen.economy = ecoOn;
    // like the function: economy on = only economy dishes are served. `ignoreFilter` deliberately serves both, to prove the
    // screen's own chip guard drops the one that fails the chip whatever the server did.
    const served = ecoOn && !opts.ignoreFilter ? dishes.filter((d) => (d as { id: string }).id === 'eg-070') : dishes;
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recipes: served, metadata: { model: 'library', attempts: 0, requestId: 'r' }, quota }) });
  });
  await p.goto('/fridge');
  // meal first: picking one opens the fridge grid
  await p.getByRole('radio', { name: 'غداء' }).click();
  for (const ing of ['فراخ', 'بصل', 'طماطم']) await p.getByRole('button', { name: ing, exact: true }).first().click();
  // «كمّل» in the bar opens the preferences step; the chips live inside it (aria-hidden until it is up)
  await p.getByRole('button', { name: 'كمّل', exact: true }).click();
  for (const label of prefs) await p.getByRole('button', { name: label, exact: true }).click();
  await p.getByRole('button', { name: 'يلا نشوف هنعمل إيه', exact: true }).click();
  await p.waitForURL(/\/stove/, { timeout: 20_000 });
  await expect(p.locator('.stove-stage .dish').first()).toBeVisible({ timeout: 15_000 });
  return seen;
}

test('economy on: the phone sends economy, only the economy dish reaches the stove, and the time is on the card', async ({ page }) => {
  const seen = await toStove(page, ['اقتصادية'], [rich, eco]);
  expect(seen.economy).toBe(true);
  const names = await page.locator('.stove-stage .dish .nm').allTextContents();
  expect(names.join(' ')).toContain('شوربة');
  expect(names.join(' ')).not.toContain('مافيه');
  const times = await page.getByTestId('card-time').allTextContents();
  expect(times.length).toBeGreaterThan(0);
  expect(times[0]).toMatch(/دقيقة|ساعة/);
  expect(await page.locator('.stove-stage').innerText()).not.toMatch(/جنيه|ج\.م|EGP|\$/);
});

test('no chip: both dishes are served, so the filter is what removed one', async ({ page }) => {
  const seen = await toStove(page, [], [rich, eco]);
  expect(seen.economy).toBeFalsy();
  const names = await page.locator('.stove-stage .dish .nm').allTextContents();
  expect(names.join(' ')).toContain('شوربة');
  expect(names.join(' ')).toContain('مافيه');
});

test('server ignores the chip: the screen still drops a dish that needs an expensive non-essential', async ({ page }) => {
  // main 2026-12-06: اقتصادية is the grade rule again, and the screen's guard is the fridge-aware one the owner described.
  // A dish over the limit on an expensive essential the cook does NOT own is not this chip's business (the missing-
  // ingredient logic owns it); a dish that needs an expensive non-essential he does not have is dropped whatever the
  // server sent. af-010 is chicken with nuts, and there are no nuts in this kitchen.
  const nuts = { ...recipe({ name: 'مافيه', description: 'يخنة فراخ بالمكسرات.' }), id: 'af-010', totalTimeMinutes: 40 };
  await toStove(page, ['اقتصادية'], [nuts, eco], { ignoreFilter: true });
  const names = await page.locator('.stove-stage .dish .nm').allTextContents();
  expect(names.join(' ')).toContain('شوربة');
  expect(names.join(' ')).not.toContain('مافيه');
});
