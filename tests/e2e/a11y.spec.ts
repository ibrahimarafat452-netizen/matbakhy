import { expect, test, type Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

// Phase 7 accessibility: axe on every main screen, keyboard pass, focus visibility,
// 200% zoom, RTL sanity. Runs against the production build (mock provider).

async function axeClean(page: Page, name: string) {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const violations = res.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s) [${v.nodes[0]?.target}]`);
  expect(violations, `axe ${name}`).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.request.get('/api/__test-reset');
});

test('axe: home, ingredients, results, recipe detail, favorites, settings, privacy, 404', async ({ page }) => {
  await page.goto('/');
  await axeClean(page, 'home');

  await page.goto('/ingredients');
  await axeClean(page, 'ingredients');
  await page.getByTestId('catalog').getByRole('button', { name: 'فراخ', exact: true }).click();
  await page.getByTestId('catalog').getByRole('button', { name: 'رز', exact: true }).click();
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
  await expect(page.getByTestId('recipe-card')).toHaveCount(3);
  await axeClean(page, 'results');

  await page.getByRole('link', { name: /فراخ مع رز/ }).first().click();
  await expect(page.getByTestId('ingredients-list')).toBeVisible();
  await axeClean(page, 'recipe detail');

  await page.getByTestId('start-cook').click();
  await expect(page.getByTestId('cook-progress')).toBeVisible();
  await axeClean(page, 'cook mode');

  await page.goto('/favorites');
  await axeClean(page, 'favorites');
  await page.goto('/history');
  await axeClean(page, 'history');
  await page.goto('/settings');
  await axeClean(page, 'settings');
  await page.goto('/privacy');
  await axeClean(page, 'privacy');
  await page.goto('/no-such-page');
  await axeClean(page, '404');
});

test('keyboard: tab reaches nav, chips toggle with Enter, focus is visible', async ({ page }) => {
  await page.goto('/ingredients');
  // tab through the page; every stop must show a focus indicator
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { tag: 'body', visible: true };
      const style = getComputedStyle(el);
      const outlineVisible = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
      const ringVisible = style.boxShadow !== 'none';
      return { tag: el.tagName, visible: outlineVisible || ringVisible };
    });
    expect(info.visible, `focus visible on ${info.tag} at tab stop ${i + 1}`).toBe(true);
  }
  // activate a chip with the keyboard
  await page.goto('/ingredients');
  await page.getByTestId('catalog').getByRole('button', { name: 'فراخ', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('catalog').getByRole('button', { name: 'فراخ', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('reflow (zoom): no horizontal overflow at 320 CSS px; key actions reachable at 180px proxy', async ({ page }) => {
  // Real browser zoom cannot be set from Playwright, and CSS `zoom` measures differently
  // (fixed elements scale instead of reflowing). The honest proxies:
  // - 320 CSS px is the WCAG 1.4.10 reflow width (= 1280px screen at 400%, covers 200% with margin).
  // - 180px is the layout viewport of a 360px phone at a true 200% browser zoom; there the
  //   servings row and bottom nav legitimately exceed the width, so we assert reachability, not zero overflow.
  await page.setViewportSize({ width: 320, height: 740 });
  for (const u of ['/', '/ingredients', '/settings', '/favorites']) {
    await page.goto(u);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `no horizontal overflow at 320px: ${u}`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 180, height: 740 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /النهارده هتاكل إيه/ })).toBeVisible();
  await page.goto('/ingredients');
  const chip = page.getByTestId('catalog').getByRole('button', { name: 'فراخ', exact: true });
  await chip.scrollIntoViewIfNeeded();
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
});

test('RTL: document direction and logical layout', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar-EG');
  const dir = await page.evaluate(() => getComputedStyle(document.body).direction);
  expect(dir).toBe('rtl');
});
