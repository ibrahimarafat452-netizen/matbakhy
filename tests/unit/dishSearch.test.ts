import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { searchDishes, closestDishes, missingQualifiers, type DishEntry } from '@/lib/library/dishSearch';

const idx = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as DishEntry[];
const strip = (s: string) => s.replace(/\s*\(.*\)\s*$/, '');
const deHamza = (s: string) => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى|ي/g, 'ى');
const tashkeel = (s: string) => s.split('').map((c) => (/\s/.test(c) ? c : c + '\u064E')).join('');
const typo = (s: string) => { const ws = s.split(' '); let k = 0; ws.forEach((w, j) => { if (w.length > ws[k]!.length) k = j; }); const w = ws[k]!; const i = Math.floor(w.length / 2); ws[k] = w.slice(0, i) + w.slice(i + 1); return ws.join(' '); };

describe('dish search over the real 595-dish index', () => {
  it('an exact name never lists a one-letter-away dish next to it (كشري must not end with كاري)', () => {
    const r = searchDishes(idx, 'كشري', 12);
    expect(r.length).toBeGreaterThan(0);
    expect(r.map((x) => x.name).join(' ')).not.toContain('كاري');
    for (const h of r) expect(h.score, h.name).toBeGreaterThanOrEqual(80);
  });

  it('the typo form still finds the dish when nothing scores high', () => {
    const r = searchDishes(idx, 'كشرى', 12);
    expect(r.map((x) => x.name).join(' ')).toContain('كشري');
  });

  it('has the full index', () => expect(idx.length).toBe(640)); // 597 - 2 duplicate rows, +35 from the owner's 2026-12-05 batch, +10 healthy mains the same day
  it('exact name finds the dish first', () => {
    for (const e of idx.filter((x) => (x as { kind?: string }).kind !== 'side')) { // REPLAY NOTE: side-only records (kind 'side') are not dishes, so not searchable (Ibrahim 2026-12-04)
      const r = searchDishes(idx, e.name, 6); expect(r.map((x) => x.id), e.name).toContain(e.id); expect(r[0]!.score, e.name).toBe(100); }
  }, 60000);
  it('hamza / ta marbuta / ya forms and diacritics still find it', () => {
    for (const e of idx.filter((x) => (x as { kind?: string }).kind !== 'side')) { // REPLAY NOTE: side-only records (kind 'side') are not dishes, so not searchable (Ibrahim 2026-12-04)
     
      expect(searchDishes(idx, deHamza(strip(e.name)), 12).map((x) => x.id), e.name).toContain(e.id);
      expect(searchDishes(idx, tashkeel(strip(e.name)), 12).map((x) => x.id), e.name).toContain(e.id);
    }
  }, 60000);
  it('one dropped letter in a name still finds it (long names)', () => {
    let tested = 0;
    for (const e of idx.filter((x) => (x as { kind?: string }).kind !== 'side')) { // REPLAY NOTE: side-only records (kind 'side') are not dishes, so not searchable (Ibrahim 2026-12-04)
      const n = strip(e.name); if (n.replace(/ /g, '').length < 7) continue; tested++; expect(searchDishes(idx, typo(n), 20).map((x) => x.id), e.name).toContain(e.id); }
    expect(tested).toBeGreaterThan(300);
  }, 60000);
  it('article ال and aliases', () => {
    expect(searchDishes(idx, 'الكشري')[0]!.name).toBe('كشري');
    expect(searchDishes(idx, 'كوشري').map((x) => x.name)).toContain('كشري');
    expect(searchDishes(idx, 'ورق عنب').map((x) => x.name)).toContain('محشي ورق عنب');
    expect(searchDishes(idx, 'مسمن').map((x) => x.name)).toContain('مسمن (فطير مغربي)');
    expect(searchDishes(idx, 'فطير مغربي').map((x) => x.name)).toContain('مسمن (فطير مغربي)');
  });
  it('a miss returns nothing, and closest names are offered', () => {
    expect(searchDishes(idx, 'سوشي سالمون')).toEqual([]);
    expect(searchDishes(idx, 'ز')).toEqual([]);
    expect(closestDishes(idx, 'كبده بالمشروم').length).toBeGreaterThan(0);
  });
});
describe('closest names on a miss', () => {
  it('offers real near names for a misspelling and nothing unrelated for a foreign dish', () => {
    expect(closestDishes(idx, 'كبده بالمشروم').map((x) => x.name).join('|')).toContain('كبدة');
    expect(closestDishes(idx, 'سوشي سالمون').map((x) => x.name).join('|')).toContain('سوشي');
  });
});

/** R10 (auditor 2026-12-04): bare «كبدة» led with «كبدة فراخ». A dish that adds a protein the cook did not type
 *  waits behind the dishes that add none, so «كبدة» finds the liver dishes and «كبدة فراخ» still shows. */
describe('a name that adds a protein the cook did not type does not lead', () => {
  it('«كبدة» leads with the liver dishes, not «كبدة فراخ»', () => {
    const r = searchDishes(idx, 'كبدة', 6);
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]!.name).not.toBe('كبدة فراخ');
    expect(r[0]!.name).toContain('كبدة');
  });

  it('the same for the ه spelling', () => {
    const r = searchDishes(idx, 'كبده', 6);
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]!.name).not.toBe('كبدة فراخ');
  });

  it('«كبدة فراخ» typed in full still finds itself first', () => {
    expect(searchDishes(idx, 'كبدة فراخ', 6)[0]!.name).toBe('كبدة فراخ');
  });

  it('a name that adds no protein is not pushed back: «كبدة إسكندراني» still leads with itself', () => {
    expect(searchDishes(idx, 'كبدة إسكندراني', 6)[0]!.name).toBe('كبدة إسكندراني');
  });
});

describe('qualifier tolerance (main 2026-12-04: ممبار محشي بالأرز must use the library dish)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const idx = (JSON.parse(require('node:fs').readFileSync('public/library/index.json', 'utf8')).dishes ?? JSON.parse(require('node:fs').readFileSync('public/library/index.json', 'utf8'))) as DishEntry[];
  it('finds ممبار for «ممبار محشي بالأرز»', () => {
    const h = searchDishes(idx, 'ممبار محشي بالأرز', 6);
    expect(h.map((x) => x.id)).toContain('eg-024');
  });
  it('does not turn a ممبار request into a plain rice dish', () => {
    expect(searchDishes(idx, 'ممبار محشي بالأرز', 6).every((x) => !/^(رز|أرز)\b/.test(x.name))).toBe(true);
  });
  it('a dish we do not have still misses', () => expect(searchDishes(idx, 'سوشي بالسلمون المدخن', 6)).toEqual([]));
});

describe('missingQualifiers: an asked-for ingredient the dish lacks is named, never swapped silently', () => {
  it('shrimp asked, meat béchamel served', () => expect(missingQualifiers('مكرونة بالبشاميل والجمبري', 'مكرونة بشاميل', ['مكرونة', 'لحمة مفرومة', 'لبن'])).toEqual(['جمبري']));
  it('nothing missing when the dish has it', () => expect(missingQualifiers('مكرونة بالبشاميل والجمبري', 'مكرونة بشاميل بالجمبري', ['جمبري'])).toEqual([]));
  it('meat asked and the dish has minced beef: same thing', () => expect(missingQualifiers('بشاميل باللحمة', 'مكرونة بشاميل', ['لحمة مفرومة'])).toEqual([]));
  it('a plain name has no qualifiers', () => expect(missingQualifiers('كشري', 'كشري', [])).toEqual([]));
  it('chicken asked, koshary served', () => expect(missingQualifiers('كشري بالفراخ', 'كشري', ['عدس', 'أرز'])).toEqual(['فراخ']));
});
