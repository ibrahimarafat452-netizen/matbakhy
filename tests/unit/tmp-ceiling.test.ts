import { describe, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { multiLibrary, haveSet } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const ctx = (keys: string[], mealType: string): Context => ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false } as unknown as Context);
describe('ceiling', () => {
  it('why dinner loses candidates', () => {
    const picks = ['lentils', 'onion', 'cumin'];
    const c = ctx(picks, 'dinner');
    const have = haveSet(c);
    const sel = new Set(picks);
    const pool = index.filter((e) => (e.mealTypes ?? []).includes('dinner'));
    const cand = pool.filter((e) => (e.coreIds ?? []).some((id) => sel.has(id)) && e.coreIds.filter((id) => !have.has(id)).length <= 2);
    const m = multiLibrary(c, index, false, 8, 6, undefined);
    const got = new Set([...m.strong, ...m.near].map((e) => e.id));
    console.log('have', [...have].join(','));
    for (const e of cand) console.log(e.coreIds.filter((id) => !have.has(id)).length, got.has(e.id) ? 'SERVED' : 'cut   ', e.dishType, e.name, '|', (e.coreIds ?? []).join(','));
  });
});
