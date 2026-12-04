import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PHOTO_TAGS, PLACEHOLDER_IMAGE, recipeImage, DISH_TYPE_POOL, photoMatches } from '@/ui/mock/images';
import { DISH_TYPES } from '@/contract/schema';

const r = (name: string, dishType: (typeof DISH_TYPES)[number], ing: string[]) => ({ name, dishType, ingredients: ing.map((name) => ({ name })) });

describe('honest dish photos', () => {
  it('every dishType yields a matching pool photo or the neutral placeholder, never a mismatch', () => {
    for (const t of DISH_TYPES) {
      const src = recipeImage(r('طبق', t, ['فراخ', 'بطاطس']));
      if (src === PLACEHOLDER_IMAGE) continue;
      const ids = new Set(['chicken', 'potato']);
      const file = src.replace('/img/pool/', '').replace('.webp', '');
      expect(DISH_TYPE_POOL[t].some((p) => p === src), `${t} -> ${src}`).toBe(true);
      expect(photoMatches(file, ids), `${t}: ${src} is not tagged for chicken+potato`).toBe(true);
    }
  });
  it('the reported bug: baked chicken with potatoes never gets a boiled-beef stew photo', () => {
    for (const t of ['stew', 'grill'] as const) expect(recipeImage(r('فراخ مع بطاطس بالفرن', t, ['فراخ', 'بطاطس', 'ملح']))).toBe(PLACEHOLDER_IMAGE);
  });
  it('a recipe that really has the tagged thing gets that photo', () => {
    expect(recipeImage(r('كباب لحمة', 'grill', ['لحمة مفرومة', 'بصل']))).toMatch(/^\/img\/pool\/grill-\d\.webp$/);
    expect(recipeImage(r('ملوخية', 'generic', ['ملوخية', 'ثوم']))).toBe('/img/dishes/molokhia-1.webp'); // the dish itself, by name, wins over the pool photo
    expect(recipeImage(r('طاجن بالملوخية والفراخ', 'generic', ['ملوخية', 'فراخ']))).toMatch(/^\/img\/dishes\/molokhia-1\.webp$/);
    expect(recipeImage(r('سمك مشوي', 'fish', ['سمك', 'ليمون']))).toMatch(/^\/img\/pool\/fish-\d\.webp$/);
  });
  it('unvouched photos are never used', () => {
    const ids = ['beef', 'minced_beef', 'chicken', 'rice', 'eggs', 'tomato', 'carrot', 'flour', 'fish', 'lentils'].flatMap((i) => [i]);
    for (const f of ['salad-3', 'generic-1', 'generic-3', 'pastry-1', 'pastry-2', 'dip-1']) expect(photoMatches(f, new Set(ids))).toBe(false);
  });
  it('every tagged photo file exists, and the placeholder is a self-contained data URI', () => {
    for (const f of Object.keys(PHOTO_TAGS)) expect(existsSync(`public/img/pool/${f}.webp`), f).toBe(true);
    expect(PLACEHOLDER_IMAGE.startsWith('data:image/svg+xml')).toBe(true);
  });
});

import { stoveCardImage } from '../../src/ui/mock/images';
describe('stove card image', () => {
  it('uses a drawn dish-type plate (3 variants by name hash) when there is no honest photo, generic for unknown types', () => {
    expect(stoveCardImage({ name: 'مسقعة', dishType: 'stew', ingredients: [] })).toMatch(/^\/art\/dish-types\/dish-type-stew-[123]\.webp$/);
    expect(stoveCardImage({ name: 'حاجة', dishType: 'zzz', ingredients: [] })).toMatch(/^\/art\/dish-types\/dish-type-generic-[123]\.webp$/);
    const names = ['بامية', 'مسقعة', 'ملوخية', 'كوارع', 'قلقاس', 'سبانخ', 'حرشة', 'هريس'];
    expect(new Set(names.map((n) => stoveCardImage({ name: n, dishType: 'stew', ingredients: [] }))).size).toBeGreaterThan(1);
    expect(stoveCardImage({ name: 'مسقعة', dishType: 'stew', ingredients: [] })).toBe(stoveCardImage({ name: 'مسقعة', dishType: 'stew', ingredients: [] }));
    expect(stoveCardImage({ name: 'شكشوكة بالجبنة', dishType: 'eggs', ingredients: [] })).toBe('/img/dishes/shakshuka-1.webp');
  });
  it('an invention always gets the fantasy card, even when its name matches a photographed dish', () => {
    expect(stoveCardImage({ name: 'شكشوكة شمشون', dishType: 'eggs', inventedBy: 'shamshon', ingredients: [] })).toBe('/art/dish-types/dish-fantasy.webp');
  });
});
