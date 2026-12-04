import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const ctx = (keys: string[], mealType = 'any'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false,
} as unknown as Context);
const ids = (keys: string[], meal = 'any') => { const m = multiLibrary(ctx(keys, meal), index, false, 8, 6); return [...m.strong, ...m.near].map((e) => e.id); };

describe('near-duplicates: the better-matching dish wins (bug 2, béchamel pair)', () => {
  it('eg-045 مكرونة بشاميل wins over hm-019 when it is missing less', () => {
    const r = ids(['pasta', 'minced_beef', 'milk']);
    expect(r).toContain('eg-045'); expect(r).not.toContain('hm-019');
  });
  it('and when the cook has everything for it', () => {
    const r = ids(['pasta', 'minced_beef', 'milk', 'flour']);
    expect(r).toContain('eg-045');
  });
});

describe('meal gate: with no meal picked (أي وقت) no single-meal dish is hidden by its tag (bug 1)', () => {
  it('every dish tagged for exactly one meal is shown for any-time when its own ingredient set is picked and nothing else competes', () => {
    // dishes that share a family with another dish on the same ingredients are covered by the dedupe rule; the meal tag must never be the reason
    const single = index.filter((e) => e.kind !== 'side' && e.hasContent && (e.mealTypes ?? []).length === 1 && !(e.mealTypes ?? []).includes('pickles' as never));
    let hiddenByMeal = 0;
    for (const e of single) {
      const keys = e.coreIds.filter((i) => !['salt', 'water', 'oil', 'sugar'].includes(i));
      if (!keys.length) continue;
      const any = multiLibrary(ctx(keys, 'any'), index, false, 500, 500);
      const picked = multiLibrary(ctx(keys, e.mealTypes![0]!), index, false, 500, 500);
      const inAny = [...any.strong, ...any.near].some((x) => x.id === e.id);
      const inOwn = [...picked.strong, ...picked.near].some((x) => x.id === e.id);
      if (inOwn && !inAny) hiddenByMeal++; // shown for its own meal but gone at any-time: the tag would be hiding it
    }
    expect(hiddenByMeal).toBe(0);
  });
  it('eg-067 شوربة عدس (dinner only) is returned at any-time for عدس + بصل + كمون', () => {
    expect(ids(['lentils', 'onion', 'cumin'], 'any')).toContain('eg-067');
  });
});
