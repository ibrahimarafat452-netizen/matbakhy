import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import { servePage, spreadSimilar } from '../../functions/_lib/library';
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
