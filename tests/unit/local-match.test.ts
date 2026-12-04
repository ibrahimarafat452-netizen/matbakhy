import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { generateOnPhone, resetLocalIndex, matchOnPhone, loadLocalIndex } from '@/lib/library/localMatch';
import { surprisePool, pickLibraryRecipe } from '../../src/ui/components/ux2/pickDish';
import { pushRecent, readRecent } from '../../src/ui/hooks/recentDishes';
import { libraryIndexSchema } from '@/contract/library';
import { cacheRecipes, type StoredRecipe } from '@/services/storage';
import type { GenerateRequest } from '@/lib/recipe-engine/schema';

const indexJson = readFileSync('public/library/index.json', 'utf8');
const index = libraryIndexSchema.parse(JSON.parse(indexJson));
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const offlineExceptAssets = () => vi.fn(async (url: string) => {
  if (url === '/library/index.json') return ok(JSON.parse(indexJson));
  if (url === '/library/tags.json') return ok(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
  const m = /^\/library\/dish\/(.+)\.json$/.exec(url);
  if (m) return ok(JSON.parse(readFileSync(`public/library/dish/${decodeURIComponent(m[1]!)}.json`, 'utf8')));
  throw new TypeError('offline');
});
const req = (names: string[], meal: GenerateRequest['mealType'] = 'lunch'): GenerateRequest => ({
  ingredients: names.map((n) => ({ name: n })), pantryIngredients: [], mealType: meal, servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 1,
}) as GenerateRequest;

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  resetLocalIndex();
});
afterEach(() => vi.unstubAllGlobals());

describe('N4 matching on the phone', () => {
  it('matches library dishes from the cached index with no server call', async () => {
    const f = offlineExceptAssets();
    vi.stubGlobal('fetch', f);
    const out = await generateOnPhone(req(['فراخ', 'رز']));
    expect(out?.source).toBe('library');
    expect(out!.recipes.length).toBeGreaterThan(0);
    expect(out!.recipes[0]!.steps.length).toBeGreaterThan(0);
    expect(f.mock.calls.every(([u]) => String(u).startsWith('/library/'))).toBe(true);
  });
  it('uses the same ranking code as the server (strong ids come first)', async () => {
    const idx = await (async () => { vi.stubGlobal('fetch', offlineExceptAssets()); return loadLocalIndex(); })();
    const m = matchOnPhone(req(['فراخ', 'رز']), idx);
    expect(m.strong.length + m.near.length).toBeGreaterThan(0);
    expect(index.length).toBe(idx.length);
  });
  it('shows saved dishes when the index is not cached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const dish = JSON.parse(readFileSync(`public/library/dish/${index.find((e) => e.hasContent)!.id}.json`, 'utf8')).recipe;
    cacheRecipes([{ ...dish, id: 'saved-1', matchStatus: 'unknown' } as StoredRecipe]);
    const out = await generateOnPhone(req(['فراخ']));
    expect(out?.source).toBe('saved');
    expect(out!.recipes[0]!.id).toBe('saved-1');
  });
  it('returns null only when nothing is cached at all', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    expect(await generateOnPhone(req(['فراخ']))).toBeNull();
  });
});

describe('N6 «فاجئني» library first', () => {
  // the surprise pool follows content + meal fit; reviewed is a badge, not a gate (owner decision via main, 2026-12-04)
  it('pool has content, fits the meal and skips recent dishes, whatever the badge says', () => {
    const idx = [
      { id: 'a', name: 'أ', reviewed: true, hasContent: true, mealTypes: ['lunch'] },
      { id: 'b', name: 'ب', reviewed: true, hasContent: true, mealTypes: ['lunch'] },
      { id: 'c', name: 'ج', reviewed: false, hasContent: true, mealTypes: ['lunch'] },
      { id: 'd', name: 'د', reviewed: true, hasContent: false, mealTypes: ['lunch'] },
      { id: 'e', name: 'هـ', reviewed: true, hasContent: true, mealTypes: ['breakfast'] },
    ];
    expect(surprisePool(idx, 'lunch', ['أ']).map((x) => x.id)).toEqual(['b', 'c']);
    expect(surprisePool(idx, 'lunch', ['أ', 'ب']).map((x) => x.id)).toEqual(['c']);
    expect(surprisePool(idx, 'lunch', ['أ', 'ب', 'ج']).map((x) => x.id)).toEqual(['a', 'b', 'c']); // never emptied by the recent list
  });
  it('picks a dish with no server call and not a recent one', async () => {
    const f = offlineExceptAssets();
    vi.stubGlobal('fetch', f);
    const first = await pickLibraryRecipe('lunch', undefined, () => 0);
    expect(first?.steps.length).toBeGreaterThan(0);
    pushRecent([first!.name]);
    const second = await pickLibraryRecipe('lunch', undefined, () => 0);
    expect(second!.name).not.toBe(first!.name);
    expect(readRecent()).toContain(first!.name);
    expect(f.mock.calls.every(([u]) => String(u).startsWith('/library/'))).toBe(true);
  });
  it('offline with no index still gives a saved dish', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const dish = JSON.parse(readFileSync(`public/library/dish/${index.find((e) => e.hasContent)!.id}.json`, 'utf8')).recipe;
    cacheRecipes([{ ...dish, id: 'saved-2', matchStatus: 'unknown' } as StoredRecipe]);
    expect((await pickLibraryRecipe('lunch'))?.id).toBe('saved-2');
  });
});
