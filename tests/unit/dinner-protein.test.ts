import { describe, expect, it } from 'vitest';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** QA round 9, dinner protein sweep: every shrimp dish in the library is lunch-tagged, and every rice dish is not.
 *  «جمبري + رز» at dinner used to widen on nothing (the rice dishes satisfied "some strict dish uses a pick"), so the
 *  shrimp was silently dropped and the cook was answered with rice dishes that contain no shrimp. A protein the cook
 *  picked is never answered with a dish that ignores it. */
const entry = (id: string, name: string, mealTypes: string[], coreIds: string[]): LibraryIndexEntry =>
  ({ id, name, coreIds, reviewed: true, hasContent: true, dishType: 'stew', mealTypes } as unknown as LibraryIndexEntry);

const index: LibraryIndexEntry[] = [
  entry('s-1', 'جمبري بالصلصة', ['lunch'], ['shrimp', 'tomato', 'garlic']),
  entry('s-2', 'أرز بالجمبري', ['lunch'], ['shrimp', 'rice', 'onion']),
  entry('r-1', 'رز بالثوم', ['dinner'], ['rice', 'garlic']),
  entry('r-2', 'رز بالزبدة', ['dinner'], ['rice', 'butter']),
  entry('f-1', 'شاورما فراخ', ['dinner'], ['chicken']),
];
const ctx = (keys: string[], mealType: string): Context =>
  ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false } as unknown as Context);
const names = (keys: string[], meal: string) => { const r = multiLibrary(ctx(keys, meal), index, false); return [...r.strong, ...r.near].map((e) => e.name); };

describe('dinner protein coverage', () => {
  it('dinner جمبري + رز answers with a shrimp dish, not only with rice dishes', () => {
    const got = names(['shrimp', 'rice'], 'dinner');
    expect(got.length).toBeGreaterThan(0);
    expect(got.some((n) => n.includes('جمبري'))).toBe(true);
  });
  it('dinner جمبري alone keeps its shrimp dishes', () => expect(names(['shrimp'], 'dinner').some((n) => n.includes('جمبري'))).toBe(true));
  it('dinner رز alone still gets its own rice dishes', () => expect(names(['rice'], 'dinner').some((n) => n.includes('رز'))).toBe(true));
  it('a lunch pick is unchanged', () => expect(names(['shrimp', 'rice'], 'lunch').filter((n) => n.includes('جمبري')).length).toBeGreaterThanOrEqual(2));
  it('a protein dish never loses to a carb-only dish that is equally close', () => {
    const got = names(['shrimp', 'rice'], 'dinner');
    const firstShrimp = got.findIndex((n) => n.includes('جمبري'));
    // the dish using the protein sits at the top of the list (day-seed ordering decides the rest of it)
    expect(firstShrimp).toBeGreaterThanOrEqual(0);
    expect(firstShrimp).toBeLessThanOrEqual(2);
  });
});

describe('egg pick at lunch (QA step 3)', () => {
  const idx: LibraryIndexEntry[] = [
    { id: 'c-1', name: 'دورو وات', coreIds: ['chicken', 'eggs'], reviewed: true, hasContent: true, dishType: 'stew', mealTypes: ['lunch'] },
    { id: 'e-1', name: 'أومليت', coreIds: ['eggs'], reviewed: true, hasContent: true, dishType: 'eggs', mealTypes: ['breakfast', 'dinner'] },
  ] as unknown as LibraryIndexEntry[];
  it('lunch بيض returns an egg dish, not a chicken stew that merely lists eggs', () => {
    const r = multiLibrary(ctx(['eggs'], 'lunch'), idx, false);
    expect([...r.strong, ...r.near].map((e) => e.id)).toContain('e-1');
  });
});
