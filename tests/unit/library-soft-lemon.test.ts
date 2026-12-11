import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

/** Ibrahim 2026-12-04 12:46: in these dishes lemon, olives, thyme, herbs and preserved lemon are assumed or optional.
 *  They must never be essential, and must never sit in coreIds, so they can never push a dish into «ناقصك». */
// 2026-12-11 (Ibrahim via main): ar-029 «فراخ بالزيتون» left this set - the reviewed essentials list names olives
// essential there, which reverses the 2026-12-04 reading for that one dish.
const IDS = ['lt-005', 'tb-116', 'wd-019', 'wd-056'];
const SOFT_IDS = ['lemon', 'olives', 'preserved_lemon', 'thyme', 'fresh_coriander', 'parsley', 'herbs', 'mint', 'basil'];
const SOFT_LINE = /ليمون|زيتون|زعتر|كزبرة|بقدونس|أعشاب|نعناع|ريحان/;
const OIL = /^زيت زيتون/;
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as { id: string; coreIds: string[] }[];

// 2026-12-11 (Ibrahim via main): the reviewed essentials list names olives as essential for ar-029 «فراخ بالزيتون», so that
// one dish is no longer in the soft set. Everything else here still holds.
describe('lemon, olives, thyme and herbs never block these dishes', () => {
  for (const id of IDS) {
    it(`${id}: no soft id in coreIds (file and index), no soft line is essential`, () => {
      const d = JSON.parse(readFileSync(`public/library/dish/${id}.json`, 'utf8'));
      for (const s of SOFT_IDS) expect(d.coreIds, `${id} file ${s}`).not.toContain(s);
      const e = index.find((x) => x.id === id)!;
      for (const s of SOFT_IDS) expect(e.coreIds, `${id} index ${s}`).not.toContain(s);
      for (const l of d.recipe.ingredients) if (SOFT_LINE.test(l.name) && !(OIL.test(l.name) && id !== 'wd-056')) expect(l.core, `${id}: ${l.name}`).toBeFalsy();
    });
  }
  it('the main ingredients stay essential', () => {
    const need: Record<string, string> = { 'ar-029': 'chicken', 'lt-005': 'fish', 'tb-116': 'potato', 'wd-019': 'chicken', 'wd-056': 'fish' };
    for (const [id, c] of Object.entries(need)) expect(index.find((x) => x.id === id)!.coreIds, id).toContain(c);
  });
});

describe('wd-056 olive oil is optional (Ibrahim via main 2026-12-04)', () => {
  it('oil line core false, olive_oil not in coreIds, not blocking', () => {
    const d = JSON.parse(readFileSync('public/library/dish/wd-056.json', 'utf8'));
    expect(d.recipe.ingredients.find((l: { name: string }) => OIL.test(l.name)).core).toBe(false);
    expect(d.coreIds).toEqual(['fish', 'garlic']);
    const e = JSON.parse(readFileSync('public/library/index.json', 'utf8')).find((x: { id: string }) => x.id === 'wd-056');
    expect(e.coreIds).toEqual(['fish', 'garlic']);
  });
});
