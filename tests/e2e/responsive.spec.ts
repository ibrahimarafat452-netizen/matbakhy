import { expect, test } from '@playwright/test';

// Phase 7 responsive sweep: no horizontal overflow and no clipped key actions on
// 360 / 390 / 430 / tablet / desktop, on the busiest screens.

const WIDTHS = [
  { name: '360', width: 360, height: 740 },
  { name: '390', width: 390, height: 844 },
  { name: '430', width: 430, height: 932 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 },
];

test.beforeEach(async ({ page }) => {
  await page.request.get('/api/__test-reset');
});

for (const vp of WIDTHS) {
  test(`no horizontal overflow at ${vp.name} (${vp.width}px)`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const check = async (label: string) => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${label} @${vp.width}px`).toBeLessThanOrEqual(1);
    };

    await page.goto('/');
    await check('home');
    await page.goto('/ingredients');
    await check('ingredients');

    await page.getByTestId('catalog').getByRole('button', { name: 'فراخ', exact: true }).click();
    await page.getByTestId('catalog').getByRole('button', { name: 'رز', exact: true }).click();
    await page.getByRole('button', { name: 'تمام' }).click();
    await page.getByRole('button', { name: 'اقترحلي أكلات' }).click();
    await expect(page.getByTestId('recipe-card')).toHaveCount(3);
    await check('results');

    await page.getByRole('link', { name: /فراخ مع رز/ }).first().click();
    await expect(page.getByTestId('ingredients-list')).toBeVisible();
    await check('recipe detail');

    await page.getByTestId('start-cook').click();
    await expect(page.getByTestId('cook-progress')).toBeVisible();
    await check('cook mode');

    await page.goto('/settings');
    await check('settings');

    // bottom nav (mobile) or top nav (desktop) must be fully inside the viewport
    const nav = page.getByRole('navigation').first();
    const box = await nav.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
  });
}
