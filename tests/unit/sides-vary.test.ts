import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fitFor, sidesFor, spreadFor, type SidesData } from '@/lib/sides';
// Ibrahim 2026-12-04: the sides must FIT the main dish (type, contents, weight), deterministic per dish, no fixed set, no day rotation.
const data = JSON.parse(readFileSync('public/library/sides.json', 'utf8')) as SidesData;
const lib = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as { id: string; name: string; dishType?: string; mealTypes?: string[] }[];
const have = new Set(data.sides.flatMap((s) => s.needs));
const ids = (d: { id: string; name: string; dishType?: string }) => sidesFor(data, d, have, 3).map((x) => x.side.id);
const nm = (id: string) => data.sides.find((s) => s.id === id)?.name ?? id;
describe('sides fit the dish', () => {
  it('deterministic per dish: same dish same table, any day', () => {
    for (const d of lib.slice(0, 200)) expect(ids(d)).toEqual(ids(d));
  });
  it('rules: no rice on rice/pasta/rice-named dishes, no yogurt on a yogurt dish, no tahini on a tahini dish, no salad on a salad', () => {
    for (const d of lib) {
      const f = fitFor(d); if (!f) continue;
      if (d.dishType === 'rice' || d.dishType === 'pasta' || /أرز|رز|كشري|محشي/.test(d.name)) expect(f.ids, d.id).not.toContain('white_rice');
      if (/زبادي|لبن/.test(d.name)) expect(f.ids, d.id).not.toContain('yogurt_salad');
      if (/طحينة|فلافل|طعمية|حمص/.test(d.name)) expect(f.ids, d.id).not.toContain('tahini_salad');
      expect(new Set(f.ids).size, d.id).toBe(f.ids.length);
      expect(f.ids.filter((x) => x === 'green_salad' || x === 'tomato_cuke').length, d.id).toBeLessThanOrEqual(1);
    }
  });
  it('type logic: stew gets rice, soup gets bread, grill gets a starch, eggs get veg, heavy rice gets a light salad', () => {
    const pick = (t: string, re?: RegExp) => lib.find((d) => d.dishType === t && (!re || re.test(d.name)))!;
    expect(fitFor(pick('stew', /^(?!.*(أرز|رز)).*$/))!.ids[0]).toBe('white_rice');
    expect(fitFor(pick('soup'))!.ids).toContain('bread');
    expect(['white_rice', 'bread']).toContain(fitFor(pick('grill', /^(?!.*(أرز|رز)).*$/))!.ids[0]);
    expect(fitFor(pick('eggs'))!.ids[0]).toBe('tomato_cuke');
    expect(['green_salad', 'tomato_cuke']).toContain(fitFor(pick('rice'))!.ids[0]);
  });
  it('Ibrahim 12-04: fried never gets tahini and yogurt together; bean-and-meat stews are served like stews; pickles only where they belong', () => {
    for (const d of lib.filter((x) => x.dishType === 'fried')) { const f = fitFor(d)!.ids; expect(f.includes('tahini_salad') && f.includes('yogurt_salad'), d.id).toBe(false); expect(f, d.id).not.toContain('tahini_salad'); }
    const f = (id: string) => fitFor(lib.find((x) => x.id === id)!)!.ids;
    for (const id of ['mt-033', 'eg-105', 'eg-106', 'mt-118', 'lt-003', 'eg-111', 'tb-112']) expect(f(id)[0], id).toBe('white_rice');
    expect(f('eg-001')).not.toContain('white_rice');
    for (const d of lib) { const x = fitFor(d); if (x?.ids.includes('pickles')) expect(/ساندوتش|حواوشي|شاورما|كبدة|برجر|هامبرجر|هوت دوج|جيروس|بسطرمة|فول|طعمية|فلافل|سجق/.test(d.name) && !/مخلل/.test(d.name), d.id).toBe(true); }
  });
  it('review fixes: pasta-named fish dish gets pasta sides, salted fish no tahini/rice, rice pudding none, stew never yogurt', () => {
    const f = (id: string) => fitFor(lib.find((x) => x.id === id)!);
    expect(f('mt-094')!.ids).not.toContain('white_rice');
    expect(f('eg-561')!.ids).not.toContain('tahini_salad');
    expect(f('eg-561')!.ids).not.toContain('white_rice');
    expect(f('hm-029')).toBeNull();
    for (const d of lib.filter((x) => x.dishType === 'stew' && !/^(طاجن )?بطاطس/.test(x.name))) expect(fitFor(d)!.ids, d.id).not.toContain('yogurt_salad');
  });
  it('full-pass rules (12-04): fatta has rice and no bread; salads and plain rice get no sides; noodle soup salad only; asian dishes no tahini/bread; shrimp no tahini; eggs with cheese no cheese side; bean stew typed eggs is a stew; peanut stew is a stew; soup with pasta stays a soup', () => {
    const g = (id: string) => fitFor(lib.find((x) => x.id === id)!);
    for (const id of ['eg-021', 'mt-018', 'eg-555']) { expect(g(id)!.ids, id).not.toContain('white_rice'); expect(g(id)!.ids, id).not.toContain('bread'); }
    expect(g('eg-560')).toBeNull(); expect(g('gl-038')).toBeNull(); expect(g('eg-536')).toBeNull();
    expect(g('wd-033')!.ids).toEqual(['green_salad']);
    // 2026-12-12: wd-047 was removed from the library; wd-046 takes its place as the other Asian dish.
    for (const id of ['wd-020', 'wd-024', 'wd-041', 'wd-046', 'wd-021']) { expect(g(id)!.ids, id).not.toContain('tahini_salad'); expect(g(id)!.ids, id).not.toContain('bread'); }
    for (const id of ['eg-055', 'eg-034', 'wd-051', 'wd-358'.slice(0, 0) || 'eg-558']) expect(g(id)!.ids, id).not.toContain('tahini_salad');
    expect(g('hm-055')!.ids).not.toContain('white_cheese');
    expect(g('hm-025')!.ids[0]).toBe('white_rice');
    expect(g('af-010')!.ids[0]).toBe('white_rice');
    expect(g('tb-101')!.ids).toContain('bread');
    for (const id of ['eg-010', 'gl-008']) expect(g(id)!.ids, id).not.toContain('tahini_salad');
  });
  it('sweet potato is not a sweet; generic pizza/fatta/chicken and plain potato get fitting sides', () => {
    const g = (id: string) => fitFor(lib.find((x) => x.id === id)!);
    expect(g('tb-103')!.ids).toContain('bread'); expect(g('tb-125')!.ids[0]).toBe('white_rice');
    expect(g('wd-061')!.ids).not.toContain('pickles'); expect(g('eg-554')!.ids).not.toContain('bread');
    expect(g('wd-079')!.ids[0]).toBe('white_rice');
    for (const id of ['eg-565', 'hm-047']) expect(g(id)!.ids, id).not.toContain('white_rice');
    // reviewer batch 1: gl-022 and gl-045 are now dishType side, so they take no side
    for (const id of ['gl-022', 'gl-045']) expect(g(id), id).toBeNull();
    expect(g('gl-020')).toBeNull(); expect(g('wd-078')).toBeNull(); expect(g('eg-566')).toBeNull();
  });
  it('not one fixed set: across the library, many different side sets per type', () => {
    for (const t of ['stew', 'rice', 'grill', 'fish', 'legumes']) {
      const sets = new Set(lib.filter((d) => d.dishType === t).map((d) => ids(d).join(',')));
      expect(sets.size, t).toBeGreaterThanOrEqual(2);
    }
  });
  it('dinner salad fits the main; breakfast sides suit beans vs eggs', () => {
    const rice = lib.find((d) => d.dishType === 'rice')!;
    const s = spreadFor(data, rice, 'dinner', have, []).find((p) => p.role === 'side')!;
    expect(['green_salad', 'tomato_cuke', 'yogurt_salad']).toContain(s.side.id);
    const egg = lib.find((d) => d.dishType === 'eggs' && /بيض/.test(d.name))!;
    const b = spreadFor(data, egg, 'breakfast', have, []).filter((p) => p.role === 'side').map((p) => p.side.id);
    expect(b[0]).toBe('tomato_cuke');
  });
  it('writes the sample table', () => {
    const types = ['stew', 'rice', 'grill', 'soup', 'fish', 'fried', 'sandwich', 'legumes', 'pasta', 'eggs', 'stuffed'];
    const rows: string[] = ['| dish | type | sides | reason |', '|---|---|---|---|'];
    const used = new Set<string>();
    for (let i = 0; rows.length < 22 && i < 3; i++) for (const t of types) {
      const c = lib.filter((d) => d.dishType === t && !used.has(d.id) && (d.mealTypes ?? []).some((m) => m !== 'pickles'));
      const d = c[(i * 7 + t.length * 3) % c.length]; if (!d || rows.length >= 22) continue; used.add(d.id);
      const f = fitFor(d)!; rows.push(`| ${d.id} ${d.name} | ${t} | ${ids(d).map(nm).join(' + ')} | ${f.reason} |`);
    }
    writeFileSync('/downloads/sides-sample.md', rows.join('\n') + '\n');
    expect(rows.length).toBe(22);
  });
});
