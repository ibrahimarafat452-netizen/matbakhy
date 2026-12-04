import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

/** Ibrahim 2026-12-04 12:46: in these dishes lemon, olives, thyme, herbs and preserved lemon are assumed or optional.
 *  They must never be essential, and must never sit in coreIds, so they can never push a dish into «ناقصك». */
const IDS = ['ar-029', 'lt-005', 'tb-116', 'wd-019', 'wd-056'];
const SOFT_IDS = ['lemon', 'olives', 'preserved_lemon', 'thyme', 'fresh_coriander', 'parsley', 'herbs', 'mint', 'basil'];
const SOFT_LINE = /ليمون|زيتون|زعتر|كزبرة|بقدونس|أعشاب|نعناع|ريحان/;
const OIL = /^زيت زيتون/;
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as { id: string; coreIds: string[] }[];

describe('lemon, olives, thyme and herbs never block these dishes', () => {
  for (const id of IDS) {
    it(`${id}: no soft id in coreIds (file and index), no soft line is essential`, () => {
      const d = JSON.parse(readFileSync(`public/library/dish/${id}.json`, 'utf8'));
      for (const s of SOFT_IDS) expect(d.coreIds, `${id} file ${s}`).not.toContain(s);
      const e = index.find((x) => x.id === id)!;
      for (const s of SOFT_IDS) expect(e.coreIds, `${id} index ${s}`).not.toContain(s);
      for (const l of d.recipe.ingredients) if (SOFT_LINE.test(l.name) && !OIL.test(l.name)) expect(l.core, `${id}: ${l.name}`).toBeFalsy();
    });
  }
  it('the main ingredients stay essential', () => {
    const need: Record<string, string> = { 'ar-029': 'chicken', 'lt-005': 'fish', 'tb-116': 'potato', 'wd-019': 'chicken', 'wd-056': 'fish' };
    for (const [id, c] of Object.entries(need)) expect(index.find((x) => x.id === id)!.coreIds, id).toContain(c);
  });
});
