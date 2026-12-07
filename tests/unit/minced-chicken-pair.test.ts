// Ibrahim 2026-12-07 (via main): «لو كفتة الدجاج تنفع باللحمة المفرومة كمان، خليها تطلع للتانيين برضه» - فراخ مفرومة is an
// accepted alternative to لحمة مفرومة, a pair and not a replacement, so eg-585 كفتة دجاج مشوية بالزبادي shows for a cook
// holding either. The alternate lives on the dish (alts), not in a swap family: a minced-chicken pick must not claim the
// 62 minced-beef dishes, and a minced-beef pick must not be rewritten into chicken anywhere else.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { matchCatalog } from '../../src/lib/ingredients/taxonomy';
import { expandPicks, haveSet, missingLabels, multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const by = (id: string) => index.find((x) => x.id === id)!;
const ctx = (keys: string[]): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType: 'any', excluded: [], servings: 4, invent: false,
} as unknown as Context);
const served = (keys: string[]): string[] => {
  const c = ctx(keys);
  const m = multiLibrary(c, index, false, 500, 500);
  return [...m.strong, ...m.near].map((e) => e.id);
};

describe('minced chicken is a substitute for minced beef (eg-585)', () => {
  it('the catalog carries فراخ مفرومة, and the typed name resolves to it', () => {
    expect(matchCatalog('فراخ مفرومة')?.id).toBe('minced_chicken');
    expect(matchCatalog('فرخة مفرومة')?.id).toBe('minced_chicken');
    expect(matchCatalog('minced chicken')?.id).toBe('minced_chicken');
    expect(matchCatalog('لحمة مفرومة')?.id).toBe('minced_beef');
  });

  it('a cook with minced chicken sees كفتة دجاج مشوية بالزبادي, ready', () => {
    const have = ['minced_chicken', 'onion', 'yogurt', 'cucumber'];
    expect(served(have)).toContain('eg-585');
    const c = ctx(have);
    expect(missingLabels(by('eg-585'), haveSet(c))).toEqual([]);
  });

  it('a cook with minced beef sees it too, labelled with the swap', () => {
    const have = ['minced_beef', 'onion', 'yogurt', 'cucumber'];
    expect(served(have)).toContain('eg-585');
    expect(missingLabels(by('eg-585'), haveSet(ctx(have)))).toEqual(['فراخ مفرومة (ممكن لحمة مفرومة بدلها)']);
  });

  it('a whole chicken is not minced chicken', () => {
    expect(expandPicks(['chicken']).has('minced_chicken')).toBe(false);
    // no stand-in: the card names فراخ مفرومة plainly instead of promising a swap
    expect(missingLabels(by('eg-585'), haveSet(ctx(['chicken', 'onion', 'yogurt', 'cucumber'])))).toEqual(['فراخ مفرومة']);
  });

  it('the pair is scoped to this dish and never widens a swap family', () => {
    // a minced-chicken pick claims no other dish, and a minced-beef pick is not rewritten into minced chicken anywhere
    expect([...expandPicks(['minced_chicken'])]).toEqual(['minced_chicken']);
    expect([...expandPicks(['minced_beef'])]).not.toContain('minced_chicken');
    expect(index.filter((e) => e.alts?.length).map((e) => e.id)).toEqual(['eg-585']);
  });
});

