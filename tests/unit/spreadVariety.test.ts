import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { companionsFor, spreadFor, type LibEntry, type SidesData } from '../../src/lib/sides';

const lib: LibEntry[] = [
  { id: 'eg-1', name: 'فول مدمس', dishType: 'legumes', mealTypes: ['breakfast'], coreIds: ['fava', 'garlic'], reviewed: true, hasContent: true },
  { id: 'eg-2', name: 'شكشوكة', dishType: 'eggs', mealTypes: ['breakfast'], coreIds: ['eggs', 'tomato', 'onion'], reviewed: true, hasContent: true },
  { id: 'eg-3', name: 'أومليت فرنسي', dishType: 'eggs', mealTypes: ['breakfast'], coreIds: ['eggs'], reviewed: true, hasContent: true },
  { id: 'eg-4', name: 'عجة', dishType: 'eggs', mealTypes: ['breakfast'], coreIds: ['eggs', 'parsley'], reviewed: true, hasContent: true },
  { id: 'eg-5', name: 'بيض بالبسطرمة', dishType: 'eggs', mealTypes: ['breakfast'], coreIds: ['eggs', 'basterma'], reviewed: true, hasContent: true },
  { id: 'eg-6', name: 'كشري', dishType: 'legumes', mealTypes: ['lunch'], coreIds: ['rice'], reviewed: true, hasContent: true },
  { id: 'eg-7', name: 'طعمية', dishType: 'legumes', mealTypes: ['breakfast'], coreIds: ['fava'], reviewed: false, hasContent: true },
  { id: 'eg-8', name: 'بليلة', dishType: 'dessert', mealTypes: ['breakfast'], coreIds: ['wheat'], reviewed: true, hasContent: false },
];
const sides = JSON.parse(readFileSync('public/library/sides.json', 'utf-8')) as SidesData;

describe('library-driven spread companions', () => {
  const have = new Set(['eggs', 'tomato', 'onion', 'parsley', 'fava', 'garlic', 'wheat']);

  it('offers only the meal own dishes, never the anchor or its family', () => {
    const out = companionsFor(lib, 'breakfast', { id: 'eg-1', dishType: 'legumes' }, have, 0, false);
    expect(out.some((c) => c.id === 'eg-1')).toBe(false); // the anchor
    expect(out.some((c) => c.id === 'eg-6')).toBe(false); // lunch dish
    expect(out.some((c) => c.id === 'eg-7')).toBe(false); // unreviewed
    expect(out.some((c) => c.id === 'eg-8')).toBe(false); // no content
    expect(out.map((c) => c.id)).toContain('eg-2'); // شكشوكة: all ingredients at hand
  });

  it('never offers a dish that needs a shopping trip unless the anchor is fully covered', () => {
    expect(companionsFor(lib, 'breakfast', { id: 'eg-1', dishType: 'legumes' }, have, 0, false).some((c) => c.id === 'eg-5')).toBe(false);
    // with a covered candidate available, the one-missing dish never shows up
    const covered = companionsFor(lib, 'breakfast', { id: 'eg-1', dishType: 'legumes' }, have, 0, true, 10);
    expect(covered.every((c) => c.missing.length === 0)).toBe(true);
    // and it becomes the fallback only when nothing is fully covered
    const thin = new Set<string>();
    const fallback = companionsFor(lib, 'breakfast', { id: 'eg-1', dishType: 'legumes' }, thin, 0, true, 10);
    expect(fallback.some((c) => c.missing.length === 1)).toBe(true);
    expect(fallback.every((c) => c.missing.length <= 1)).toBe(true);
  });

  it('rotates with the seed and is stable for the same seed', () => {
    const a = companionsFor(lib, 'breakfast', { id: 'eg-1', dishType: 'legumes' }, have, 0, false, 10).map((c) => c.id);
    const b = companionsFor(lib, 'breakfast', { id: 'eg-1', dishType: 'legumes' }, have, 0, false, 10).map((c) => c.id);
    const c = companionsFor(lib, 'breakfast', { id: 'eg-1', dishType: 'legumes' }, have, 1, false, 10).map((c) => c.id);
    expect(a).toEqual(b); // same day, same order
    expect(a).not.toEqual(c); // next seed starts somewhere else
    expect(new Set(a)).toEqual(new Set(c)); // same set, only the rotation moved
  });

  it('puts the library companion in the spread and keeps the plating sides', () => {
    const comps = companionsFor(lib, 'breakfast', { id: 'eg-1', dishType: 'legumes' }, have, 0, false);
    const parts = spreadFor(sides, { id: 'eg-1', name: 'فول مدمس', dishType: 'legumes' }, 'breakfast', have, comps);
    expect(parts[0]!.role).toBe('companion');
    expect(parts[0]!.side.id.startsWith('lib:')).toBe(true);
    expect(parts.filter((p) => p.role === 'side').length).toBe(2);
  });

  it('falls back to the fixed sides when the library offers nothing', () => {
    const parts = spreadFor(sides, { id: 'eg-1', name: 'فول مدمس', dishType: 'legumes' }, 'breakfast', have, []);
    expect(parts[0]!.role).toBe('companion');
    expect(parts[0]!.side.id.startsWith('lib:')).toBe(false);
  });
});
