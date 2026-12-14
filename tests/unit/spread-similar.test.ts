import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import { capSimilar, servePage, spreadSimilar } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

/** Ibrahim via main 2026-12-14 (point 6): two dishes on the same protein and the same starch never share a page. */
const RAW = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const TAGS = JSON.parse(readFileSync('public/library/tags.json', 'utf8')) as { id: string; pg?: number; min?: number; healthy?: boolean }[];
const T0 = new Map(TAGS.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min, healthy: T0.get(e.id)?.healthy }));
const STARCH = new Set(['rice', 'pasta', 'bread', 'potato']);
const dish = (id: string, ids: string[]): LibraryIndexEntry => ({ id, name: id, coreIds: ids, allIds: ids, reviewed: true, hasContent: true, dishType: 'rice' } as LibraryIndexEntry);

describe('similar dishes are spread one per page', () => {
  it('twins never share a page when the fridge has other dishes to fill it', () => {
    const list = [
      dish('a', ['chicken', 'rice']), dish('b', ['chicken', 'rice']), dish('d', ['chicken', 'rice']),
      dish('e', ['beef', 'pasta']), dish('f', ['beef', 'pasta']), dish('g', ['beef', 'pasta']),
      dish('c', ['onion']), dish('h', ['liver']), dish('i', ['fish']),
    ];
    const out = spreadSimilar(list).map((e) => e.id);
    expect(out).toHaveLength(9);
    for (let p = 0; p < out.length; p += 3) {
      const page = out.slice(p, p + 3);
      expect(page.filter((id) => ['a', 'b', 'd'].includes(id)).length).toBeLessThanOrEqual(1);
      expect(page.filter((id) => ['e', 'f', 'g'].includes(id)).length).toBeLessThanOrEqual(1);
    }
  });

  it('keeps every dish: nothing is dropped to satisfy the spread', () => {
    const list = Array.from({ length: 9 }, (_, i) => dish('x' + i, ['chicken', 'rice']));
    expect(spreadSimilar(list)).toHaveLength(9);
  });

  it('the served page of a real fridge has no twin on a page', () => {
    const req = {
      ingredients: ['فراخ', 'رز', 'بصل', 'طماطم'].map((name) => ({ name })), pantryIngredients: [], mealType: 'lunch',
      servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], recentRecipeNames: [], count: 3, rotationStep: 0,
    } as unknown as GenerateRequest;
    const { ordered, ctx } = matchOnPhone(req, INDEX as never);
    const served = servePage(ordered, { ...ctx, rotation: 0 } as never);
    expect(served.length).toBeGreaterThan(3);
    for (let p = 0; p < served.length; p += 3) {
      const page = served.slice(p, p + 3);
      const keys = page.map((e) => {
        const ids = e.allIds?.length ? e.allIds : e.coreIds;
        return ids.filter((i) => !STARCH.has(i)).sort().join('+') + '|' + ids.filter((i) => STARCH.has(i)).sort().join('+');
      });
      const proteinPages = keys.filter((k) => k.split('|')[0] !== '');
      expect(new Set(proteinPages).size).toBe(proteinPages.length);
    }
  });
});

/** The membership half of point 6 (Ibrahim via main 2026-12-14, his call: diversity wins, carry floor seven of fifteen).
 *  On ten fridges over ten steps (490 three-card pages) it takes the pages that hold a twin from 145 (30%) to 106 (22%),
 *  and the carry between two steps from ten of fifteen down to seven at the tightest, never below. */
describe('the membership cap (on since 2026-12-14)', () => {
  const OTHERS = ['chicken', 'beef', 'fish', 'liver', 'tuna', 'duck', 'shrimp', 'sausage', 'minced_beef'];

  it('caps a key at three and fills the rest from the pool, never touching the reserved best', () => {
    const chosen = [...Array.from({ length: 6 }, (_, i) => dish('e' + i, ['eggs', 'bread'])), ...OTHERS.map((p, i) => dish('o' + i, [p, 'rice']))];
    const spare = ['lentils', 'chickpeas', 'white_beans', 'milk', 'cheese', 'fava'].map((p, i) => dish('s' + i, [p, 'rice']));
    const out = capSimilar(chosen, spare, 3, new Set(['e0']));
    const eggs = out.filter((e) => (e.coreIds ?? []).includes('eggs')).length;
    expect(eggs).toBeLessThanOrEqual(4);
    expect(out.some((e) => e.id === 'e0')).toBe(true);
    expect(out.length).toBe(15);
  });

  it('leaves the fifteen alone when every key is already inside the cap', () => {
    const chosen = OTHERS.map((p, i) => dish('o' + i, [p, 'rice']));
    const out = capSimilar(chosen, [], 3);
    expect(out.map((e) => e.id)).toEqual(chosen.map((e) => e.id));
  });

  it('trims the dominant type on a served fridge that has alternatives', () => {
    const FRIDGE = ['بيض', 'عيش', 'رز', 'مكرونة', 'فول', 'طماطم', 'بصل', 'جبنة بيضاء', 'لبن'];
    const req = {
      ingredients: FRIDGE.map((name) => ({ name })), pantryIngredients: [], mealType: 'breakfast', servings: 4,
      preferences: { healthy: false, quick: false }, excludedRecipeNames: [], recentRecipeNames: [], count: 3, rotationStep: 0,
    } as unknown as GenerateRequest;
    const page = matchOnPhone(req, INDEX as never).ordered.slice(0, 15);
    const PROTEINS = ['eggs', 'chicken', 'beef', 'fish', 'fava', 'lentils', 'chickpeas', 'white_beans', 'cheese', 'milk', 'minced_beef', 'liver', 'sausage', 'tuna', 'shrimp', 'duck', 'pigeon', 'trotters'];
    const typeOf = (e: LibraryIndexEntry): string => {
      const ids = e.allIds?.length ? e.allIds : e.coreIds;
      return ids.filter((id) => PROTEINS.includes(id)).sort().join('+');
    };
    const counts = new Map<string, number>();
    for (const e of page) { const k = typeOf(e); if (k) counts.set(k, (counts.get(k) ?? 0) + 1); }
    const anyOf = (id: string): number => page.filter((e) => (e.allIds?.length ? e.allIds : e.coreIds).includes(id)).length;
    // measured on this fridge with the quota on and off: the biggest single type key 6 -> 5, dishes carrying eggs 9 -> 8,
    // dishes carrying فول 8 -> 6. The quota caps a key at three, and the swap budget (three) is what leaves the rest.
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(5);
    expect(anyOf('eggs')).toBeLessThanOrEqual(8);
    expect(anyOf('fava')).toBeLessThanOrEqual(6);
  });

  it('never takes the carry between two steps below seven of fifteen on the tightest fridge', () => {
    const FRIDGE = ['بيض', 'عيش', 'رز', 'مكرونة', 'فول', 'طماطم', 'بصل', 'جبنة بيضاء', 'لبن'];
    const pages: string[][] = [];
    for (let step = 0; step < 10; step++) {
      const req = {
        ingredients: FRIDGE.map((name) => ({ name })), pantryIngredients: [], mealType: 'breakfast', servings: 4,
        preferences: { healthy: false, quick: false }, excludedRecipeNames: [], recentRecipeNames: [], count: 3, rotationStep: step,
      } as unknown as GenerateRequest;
      pages.push(matchOnPhone(req, INDEX as never).ordered.slice(0, 15).map((e) => e.id));
    }
    const overlaps = pages.slice(1).map((p, i) => p.filter((id) => pages[i]!.includes(id)).length);
    // measured on this fridge: 10, 9, 7, 10, 10, 8, 9, 8, 9 - the seven is the floor Ibrahim set, and the swap budget is
    // computed from it (15 - 7 - 5 = 3), so the floor cannot break on a fridge this shape
    expect(Math.min(...overlaps)).toBeGreaterThanOrEqual(7);
  });

  it('keeps a twin rather than leaving a hole when the pool has nothing better', () => {
    const chosen = Array.from({ length: 6 }, (_, i) => dish('e' + i, ['eggs', 'bread']));
    expect(capSimilar(chosen, [], 3).length).toBe(6);
  });
});

describe('the served page keeps its rotation promises', () => {
  const PROTEINS = ['eggs', 'chicken', 'beef', 'fish', 'fava', 'lentils', 'chickpeas', 'white_beans', 'cheese', 'milk', 'minced_beef', 'liver', 'sausage', 'tuna', 'shrimp', 'duck'];
  const keyOf = (e: LibraryIndexEntry): string => {
    const ids = e.allIds?.length ? e.allIds : e.coreIds;
    const p = ids.filter((i) => PROTEINS.includes(i)).sort();
    return p.length ? p.join('+') + '|' + ids.filter((i) => STARCH.has(i)).sort().join('+') : '';
  };
  const FRIDGE = ['بيض', 'عيش', 'رز', 'مكرونة', 'فول', 'طماطم', 'بصل', 'جبنة بيضاء', 'لبن'];
  const serve = (fridge: string[], meal: string) => {
    const req = {
      ingredients: fridge.map((name) => ({ name })), pantryIngredients: [], mealType: meal, servings: 4,
      preferences: { healthy: false, quick: false }, excludedRecipeNames: [], recentRecipeNames: [], count: 3, rotationStep: 0,
    } as unknown as GenerateRequest;
    return matchOnPhone(req, INDEX as never).ordered;
  };

  it('serves fifteen and keeps the twin pages to what the pool allows', () => {
    const page = serve(FRIDGE, 'breakfast').slice(0, 15);
    expect(page.length).toBe(15);
    let twins = 0;
    for (let p = 0; p < page.length; p += 3) {
      const keys = page.slice(p, p + 3).map(keyOf).filter(Boolean);
      if (new Set(keys).size !== keys.length) twins++;
    }
    // measured with the spread on and the cap off: this fridge's pool is 25 eggs/fava of 36, so a twin page is unavoidable
    expect(twins).toBeLessThanOrEqual(2);
  });

  it('still leads with a complete plate', () => {
    const page = serve(['فراخ', 'رز', 'بصل', 'طماطم'], 'lunch');
    const first = page[0]!;
    const ids = first.allIds?.length ? first.allIds : first.coreIds;
    expect(ids.some((id) => STARCH.has(id))).toBe(true);
  });
});
