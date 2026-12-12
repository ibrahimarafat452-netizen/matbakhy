import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { searchDishes, closestDishes } from '../../src/lib/library/dishSearch';
import { matchLibrary, closestLibrary, dishNameLibrary } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';
import { type SidesData } from '../../src/lib/sides';

/**
 * Ibrahim via main 2026-12-04: hm-033 and hm-034 are sides only; hm-027 and hm-007 are both. One record each, never
 * counted twice.
 * main 2026-12-06: hm-033 (سلطة خضرا) became a dish - «اعتبرها طبق مش side وخليها تظهر» - so it is both now: it shows as
 * a dish and the green_salad side still points at it. hm-034 stays side-only.
 */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as (LibraryIndexEntry & { kind?: string })[];
const sides = JSON.parse(readFileSync('public/library/sides.json', 'utf8')) as SidesData & { sides: { id: string; dishId?: string; needs: string[] }[] };
// 2026-12-12 (Ibrahim via main): eg-570 «سلطة طحينة بالخضار» became a side too (sides.json v6, tahini_veg_salad).
const KIND: Record<string, string> = { 'hm-033': 'both', 'hm-034': 'side', 'eg-570': 'side', 'hm-027': 'both', 'hm-007': 'both' };
const byId = new Map(index.map((e) => [e.id, e]));

describe('kind: side | dish | both', () => {
  it('the four records carry the agreed kind, in the index and in the dish file', () => {
    for (const [id, k] of Object.entries(KIND)) {
      expect(byId.get(id)?.kind, id).toBe(k);
      expect(JSON.parse(readFileSync(`public/library/dish/${id}.json`, 'utf8')).kind, id).toBe(k);
    }
  });
  it('every side with a dishId points at one record of kind side or both, and no dishId is used twice', () => {
    const seen = new Set<string>();
    for (const s of sides.sides) {
      if (!s.dishId) continue;
      expect(seen.has(s.dishId), `dishId ${s.dishId} used twice`).toBe(false);
      seen.add(s.dishId);
      expect(['side', 'both'], s.id).toContain(byId.get(s.dishId)?.kind);
    }
    for (const [id, k] of Object.entries(KIND)) expect(seen.has(id), `${id} (${k}) has a side entry`).toBe(true);
  });
  it('every record of kind side or both has a side entry; the counts add up with nothing counted twice', () => {
    const linked = new Set(sides.sides.map((s) => s.dishId).filter(Boolean));
    const sideOrBoth = index.filter((e) => e.kind === 'side' || e.kind === 'both');
    for (const e of sideOrBoth) expect(linked.has(e.id), e.id).toBe(true);
    const dishes = index.filter((e) => e.kind !== 'side');
    const sideOnly = index.filter((e) => e.kind === 'side');
    expect(dishes.length + sideOnly.length).toBe(index.length);
    expect(new Set(index.map((e) => e.id)).size).toBe(index.length);
    // 2026-12-12 (Ibrahim via main): eg-570 became a side as well, so two records are side-only now.
    expect(sideOnly.map((e) => e.id).sort()).toEqual(['eg-570', 'hm-034']);
  });
  it('a side-only record is never a dish: not searched, not matched, not served by name', () => {
    expect(searchDishes(index, 'طحينة بالليمون').map((h) => h.id)).not.toContain('hm-034');
    // hm-033 is both now, so it is a dish and it is searchable - the side-only rule is what hm-034 still proves
    expect(searchDishes(index, 'سلطة خضرا بالليمون').map((h) => h.id)).toContain('hm-033');
    expect(closestDishes(index, 'طحينة بالليمون').map((h) => h.id)).not.toContain('hm-034');
    const ctx = (keys: string[]) => ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantry: [], pantryKeys: [], mealType: 'dinner', excluded: [], servings: 2, invent: false }) as never;
    for (const keys of [['tahini'], ['lettuce', 'cucumber']]) {
      expect(['hm-034']).not.toContain(matchLibrary(ctx(keys), index, true)?.id);
      expect(closestLibrary(ctx(keys), index, true, 10).map((e) => e.id)).not.toContain('hm-034');
      expect(dishNameLibrary(ctx(keys), index, true, 10).map((e) => e.id)).not.toContain('hm-034');
    }
  });
  it('a both record is still a dish: searchable, and it also shows as a side with its needs', () => {
    expect(searchDishes(index, 'سلطة تونة بالليمون').map((h) => h.id)).toContain('hm-007');
    const data = sides as unknown as SidesData;
    const tuna = data.sides.find((x) => x.id === 'tuna_salad');
    expect(tuna?.dishId).toBe('hm-007');
    expect(tuna?.needs).toEqual(['tuna', 'cucumber', 'tomato']);
  });
});
