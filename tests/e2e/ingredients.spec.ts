import { expect, test, type Page } from '@playwright/test';

const chip = (p: Page, name: string) => p.getByTestId('catalog').getByRole('button', { name, exact: true });
const tray = (p: Page) => p.getByTestId('tray');
const expand = async (p: Page) => {
  const b = tray(p).getByRole('button', { name: 'عرض الكل' });
  if (await b.count()) await b.click();
};

test('select, search, add custom, remove, reload: state restored', async ({ page }) => {
  await page.goto('/ingredients');
  // select two from the catalog
  await chip(page, 'فراخ').click();
  await chip(page, 'رز').click();
  await expect(tray(page)).toContainText('اخترت 2');
  // search normalizes: "ارز" finds رز, "الفراخ" finds فراخ
  await page.getByRole('searchbox').or(page.getByPlaceholder('اكتب اسم المكون')).first().fill('الفراخ');
  await expect(chip(page, 'فراخ')).toBeVisible();
  await expect(chip(page, 'رز')).toHaveCount(0);
  // custom ingredient: asks main or small extra, default main
  await page.getByPlaceholder('اكتب اسم المكون').fill('كُرنب أحمر');
  await page.getByRole('button', { name: 'ضيف «كُرنب أحمر»' }).click();
  await expect(page.getByRole('dialog', { name: 'أساسي ولا إضافة بسيطة؟' })).toBeVisible();
  await page.getByRole('button', { name: 'إضافة بسيطة', exact: true }).click();
  await expect(tray(page)).toContainText('اخترت 3');
  await expect(tray(page)).toContainText('كُرنب أحمر');
  // duplicate prevention (same name, different harakat/hamza)
  await page.getByPlaceholder('اكتب اسم المكون').fill('كرنب احمر');
  await page.getByPlaceholder('اكتب اسم المكون').press('Enter');
  await expect(page.getByText('المكون ده متضاف قبل كده')).toBeVisible();
  await expect(tray(page)).toContainText('اخترت 3');
  // alias typed as custom input resolves to the catalog entry, no duplicate
  await page.getByPlaceholder('اكتب اسم المكون').fill('دجاج');
  await page.getByPlaceholder('اكتب اسم المكون').press('Enter');
  await expect(page.getByText('المكون ده متضاف قبل كده')).toHaveCount(2); // second toast, from the alias
  await expect(tray(page)).toContainText('اخترت 3');
  // remove one
  await tray(page).getByRole('button', { name: 'شيل رز' }).click();
  await expect(tray(page)).toContainText('اخترت 2');
  // reload: restored
  await page.reload();
  await expect(tray(page)).toContainText('اخترت 2');
  await expect(tray(page).getByRole('button', { name: 'شيل فراخ' })).toBeVisible();
  await expect(tray(page).getByRole('button', { name: 'شيل كُرنب أحمر' })).toBeVisible();
  await expect(tray(page).getByRole('button', { name: 'شيل رز' })).toHaveCount(0);
});

test('clear all, restore previous, save and load usual ingredients', async ({ page }) => {
  await page.goto('/ingredients');
  await chip(page, 'بطاطس').click();
  await chip(page, 'بيض').click();
  await expand(page);
  await tray(page).getByRole('button', { name: 'احفظها كمكوناتي المعتادة' }).click();
  await tray(page).getByRole('button', { name: 'امسح الكل' }).click();
  await expect(tray(page)).toContainText('لسه مااخترتش حاجة');
  await tray(page).getByRole('button', { name: 'رجّع اللي كان' }).click();
  await expect(tray(page)).toContainText('اخترت 2');
  await expand(page);
  await tray(page).getByRole('button', { name: 'امسح الكل' }).click();
  await tray(page).getByRole('button', { name: 'حمّل مكوناتي المعتادة' }).click();
  await expect(tray(page)).toContainText('اخترت 2');
});

test('home: CTA disabled with a reason until a main ingredient exists; secondary alone is not enough', async ({
  page,
}) => {
  await page.goto('/');
  const cta = page.getByRole('button', { name: 'اقترحلي أكلات' });
  await expect(cta).toBeDisabled();
  await expect(page.getByText('اختار مكون أساسي واحد على الأقل')).toBeVisible();
  await page.goto('/ingredients');
  await chip(page, 'ليمون').click(); // secondary only
  await page.goto('/');
  await expect(cta).toBeDisabled();
  await page.goto('/ingredients');
  await chip(page, 'فراخ').click();
  await page.goto('/');
  await expect(cta).toBeEnabled();
  await expect(page.getByTestId('home-selected')).toContainText('فراخ');
});

test('home: meal type, servings (1-12, default 2) and preferences persist after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'عدد الأفراد' }).locator('output')).toHaveText('2');
  await page.getByRole('button', { name: 'عشا' }).click();
  await page.getByRole('button', { name: 'زوّد' }).click();
  await page.getByRole('button', { name: 'خلال 30 دقيقة' }).click();
  await page.getByRole('button', { name: 'سهل', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'عشا' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'عدد الأفراد' }).locator('output')).toHaveText('3');
  await expect(page.getByRole('button', { name: 'خلال 30 دقيقة' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'سهل', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // bounds
  for (let i = 0; i < 15; i++)
    if (await page.getByRole('button', { name: 'زوّد' }).isEnabled())
      await page.getByRole('button', { name: 'زوّد' }).click();
  await expect(page.getByRole('group', { name: 'عدد الأفراد' }).locator('output')).toHaveText('12');
  await expect(page.getByRole('button', { name: 'زوّد' })).toBeDisabled();
});

test('keyboard only: tab to a chip, select with Space/Enter, remove from the tray, no mouse', async ({
  page,
}) => {
  await page.goto('/ingredients');
  // focus the search box, then tab into the first category, then the catalog
  await page.getByPlaceholder('اكتب اسم المكون').focus();
  await page.keyboard.type('بطاطس');
  await page.keyboard.press('Tab'); // category group: all
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab'); // through 6 category chips
  await expect(chip(page, 'بطاطس')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(chip(page, 'بطاطس')).toHaveAttribute('aria-pressed', 'true');
  await expect(tray(page)).toContainText('اخترت 1');
  await page.keyboard.press('Enter'); // Enter toggles it off
  await expect(tray(page)).toContainText('لسه مااخترتش حاجة');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(tray(page).getByRole('button', { name: 'عرض الكل' })).toBeFocused();
  await page.keyboard.press('Tab'); // done
  await page.keyboard.press('Tab');
  await expect(tray(page).getByRole('button', { name: 'شيل بطاطس' })).toBeFocused();
  // focus ring is visible (outline set by :focus-visible)
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle);
  expect(outline).toBe('solid');
  await page.keyboard.press('Enter'); // remove from the tray with the keyboard
  await expect(tray(page)).toContainText('لسه مااخترتش حاجة');
});

test('no horizontal overflow on the selector at 360 and 1280', async ({ page }) => {
  for (const w of [360, 1280]) {
    await page.setViewportSize({ width: w, height: 740 });
    await page.goto('/ingredients');
    for (const n of ['فراخ', 'رز', 'بطاطس', 'عيش فينو', 'جبنة موتزاريلا', 'لحمة مفرومة'])
      await chip(page, n).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
