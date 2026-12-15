import { describe, expect, it } from 'vitest';
import { PLACEHOLDER_IMAGE, recipeImage } from '@/ui/mock/images';
import { DISH_TYPES } from '@/contract/schema';

const r = (name: string, dishType: (typeof DISH_TYPES)[number], ing: string[]) => ({ name, dishType, ingredients: ing.map((name) => ({ name })) });

describe('drawings only', () => {
  it('a dish with no drawn class gets the neutral placeholder, never a photo', () => {
    for (const t of DISH_TYPES) expect(recipeImage(r('طبق', t, ['فراخ', 'بطاطس']))).toBe(PLACEHOLDER_IMAGE);
    expect(recipeImage(r('ملوخية', 'generic', ['ملوخية', 'ثوم']))).toBe(PLACEHOLDER_IMAGE);
  });
  it('the placeholder is a self-contained data URI', () => {
    expect(PLACEHOLDER_IMAGE.startsWith('data:image/svg+xml')).toBe(true);
  });
});

import { stoveCardImage, SUNDUS_CARD } from '../../src/ui/mock/images';
describe('stove card image', () => {
  it('uses a drawn dish-type plate (3 variants by name hash) when there is no honest photo, generic for unknown types', () => {
    expect(stoveCardImage({ name: 'مسقعة', dishType: 'stew', ingredients: [] })).toMatch(/^\/art\/dish-types\/dish-type-stew-[123]\.webp$/);
    expect(stoveCardImage({ name: 'حاجة', dishType: 'zzz', ingredients: [] })).toMatch(/^\/art\/dish-types\/dish-type-generic-[123]\.webp$/);
    const names = ['بامية', 'مسقعة', 'ملوخية', 'كوارع', 'قلقاس', 'سبانخ', 'حرشة', 'هريس'];
    expect(new Set(names.map((n) => stoveCardImage({ name: n, dishType: 'stew', ingredients: [] }))).size).toBeGreaterThan(1);
    expect(stoveCardImage({ name: 'مسقعة', dishType: 'stew', ingredients: [] })).toBe(stoveCardImage({ name: 'مسقعة', dishType: 'stew', ingredients: [] }));
    expect(stoveCardImage({ name: 'شكشوكة بالجبنة', dishType: 'eggs', ingredients: [] })).toMatch(/^\/art\/dish-types\/dish-type-eggs-[123]\.webp$/);
  });
  // Ibrahim via main 2026-12-15 (item 5): an invention now carries the current Sundus art plus the line «من اختراع سندس»,
  // so the older mouse card is no longer what the stove shows. The rule being measured is unchanged: an invention never
  // falls back to a photographed dish, whatever its name.
  it('an invention always gets the Sundus card, even when its name matches a photographed dish', () => {
    expect(stoveCardImage({ name: 'شكشوكة شمشون', dishType: 'eggs', inventedBy: 'shamshon', ingredients: [] })).toBe(SUNDUS_CARD);
  });
});
