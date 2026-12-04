import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/lib/ingredients/taxonomy';
import { closestLibrary, matchLibrary, multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';
// Ibrahim 2026-12-04 14:05: pickles never show as a breakfast/lunch/dinner/snack suggestion; only by name search and in the pickles section.
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const pickleIds = new Set(index.filter((e) => (e.mealTypes ?? []).includes('pickles' as never)).map((e) => e.id));
const ctx = (keys: string[], mealType: string): Context => ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false } as unknown as Context);
describe('no pickle dish in any meal result', () => {
  it('there are pickle dishes to leak', () => { expect(pickleIds.size).toBeGreaterThanOrEqual(4); });
  it('every single pick x every meal, strong, near and closest', () => {
    const leaks: string[] = [];
    const picks = CATALOG.filter((c) => c.role !== 'pantry').map((c) => c.id);
    for (const meal of ['breakfast', 'lunch', 'dinner', 'snack', 'any']) {
      for (const id of picks) {
        const c = ctx([id], meal);
        const r = multiLibrary(c, index, true);
        const all = [...r.strong, ...r.near, ...closestLibrary(c, index, true, 6)];
        const m = matchLibrary(c, index, true);
        if (m) all.push(m);
        for (const e of all) if (pickleIds.has(e.id)) leaks.push(`${meal}:${id}:${e.id}`);
      }
    }
    expect(leaks.slice(0, 10), `${leaks.length} leaks`).toEqual([]);
  }, 60000);
});

describe('the spread pickle tile is only the word', () => {
  it('sides.json pickles has no dish link and stays served as it is', () => {
    const sides = JSON.parse(readFileSync('public/library/sides.json', 'utf8')) as { sides: { id: string; name: string; dishId?: string; howTo?: string; servedAsIs?: boolean }[] };
    const p = sides.sides.find((s) => s.id === 'pickles')!;
    expect(p.name).toBe('مخلل');
    expect(p.dishId).toBeUndefined();
    expect(p.howTo).toBeUndefined();
    expect(p.servedAsIs).toBe(true);
  });
  it('pickle dishes stay findable by name', async () => {
    const { searchDishes } = await import('../../src/lib/library/dishSearch');
    const r = searchDishes(index as never, 'مخلل خيار');
    expect(JSON.stringify(r)).toContain('eg-573');
  });
});
