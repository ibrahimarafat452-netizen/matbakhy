import { describe, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { closestLibrary, multiLibrary, matchLibrary, thinLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const ctx = (keys: string[], mealType = 'dinner'): Context => ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false } as unknown as Context);
const picks: Array<[string, string[]]> = [
  ['chicken', ['chicken']], ['chicken+rice', ['chicken', 'rice']], ['beef+onion+tomato', ['beef', 'onion', 'tomato']],
  ['fish', ['fish']], ['eggs+tomato', ['eggs', 'tomato']], ['lentils', ['lentils']], ['potato+onion', ['potato', 'onion']],
  ['minced_beef+onion', ['minced_beef', 'onion']], ['shrimp+rice', ['shrimp', 'rice']], ['okra+beef', ['okra', 'beef']],
];
describe('impact', () => { it('prints counts', () => {
  for (const [label, sel] of picks) {
    const c = ctx(sel); const mm = multiLibrary(c, index, false); const cl = closestLibrary(c, index, false, 3);
    const th = thinLibrary(c, index, false, 3); const m = matchLibrary(c, index, false);
    console.log(`IMPACT ${label}: strong=${mm.strong.length} near=${mm.near.length} closest=${cl.length} thin=${th.length} strong1=${!!m}`);
  }
}); });
