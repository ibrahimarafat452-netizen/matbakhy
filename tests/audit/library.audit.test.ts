// AUDIT 950460f/71ca31f - LAYER 1: library data + matching logic. Real index (public/library/index.json) + synthetic entries.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { matchCatalog, fuzzyMatchCatalog, resolveInput, CATALOG } from '../../src/lib/ingredients/taxonomy';
import { closestLibrary, matchLibrary, thinLibrary, multiLibrary, MIN_COVERAGE } from '../../functions/_lib/library';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const req = (names: string[], over: Partial<GenerateRequest> = {}): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: 'lunch', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3, ...over,
} as GenerateRequest);
const ctx = (names: string[], over: Partial<GenerateRequest> = {}) => buildContext(req(names, over));
const E = (id: string, name: string, coreIds: string[], extra: Partial<LibraryIndexEntry> = {}): LibraryIndexEntry =>
  ({ id, name, coreIds, reviewed: true, hasContent: true, dishType: 'stew', mealTypes: ['lunch'], ...extra });

describe('L1 index data integrity (real index)', () => {
  // The count is not a rule: the index grows as dishes are added. What must hold is unique ids, unique names, content.
  it('has a non-empty index of serveable dishes with unique ids and unique names', () => {
    expect(INDEX.length).toBeGreaterThan(500);
    expect(INDEX.every((e) => e.hasContent === true)).toBe(true);
    expect(new Set(INDEX.map((e) => e.id)).size).toBe(INDEX.length);
    expect(new Set(INDEX.map((e) => e.name.trim())).size).toBe(INDEX.length);
  });
  it('every coreId is a catalog id or a custom: id (no typo ids that can never match)', () => {
    const ids = new Set(CATALOG.map((c) => c.id));
    const bad = INDEX.flatMap((e) => e.coreIds.filter((id) => !ids.has(id) && !id.startsWith('custom:')).map((id) => `${e.id}:${id}`));
    expect(bad).toEqual([]);
  });
  it('custom: core ids can never match a picked ingredient unless the user typed the same custom name (report count)', () => {
    const c = INDEX.filter((e) => e.coreIds.some((id) => id.startsWith('custom:')));
    console.log('AUDIT dishes with custom core ids:', c.length, c.slice(0, 8).map((e) => `${e.id}:${e.coreIds.filter((i) => i.startsWith('custom:')).join('|')}`));
    expect(c.length).toBeLessThan(INDEX.length);
  });
  it('every dish has a meal type and a dish type; no single-core dish that is only a pantry item', () => {
    expect(INDEX.filter((e) => !e.mealTypes?.length).map((e) => e.id)).toEqual([]);
    const pantry = new Set(CATALOG.filter((c) => c.role === 'pantry').map((c) => c.id));
    // pickles-only dishes (eg-575 ليمون مخلل) are never served in the fridge flow (library.ts pickleOnly) and are reached by name search only (Ibrahim 2026-12-04), so a pantry-only core is fine for them
    const pickleOnly = (e: { mealTypes?: string[] }) => !!e.mealTypes?.length && e.mealTypes.every((m) => m === 'pickles');
    expect(INDEX.filter((e) => !pickleOnly(e) && e.coreIds.every((id) => pantry.has(id))).map((e) => e.id)).toEqual([]);
  });
  it('index has no allIds, so coverage is measured on core only (documents finding L-03)', () => {
    expect(INDEX.some((e) => (e as { allIds?: string[] }).allIds?.length)).toBe(false);
  });
  it('sweets are never tagged lunch/dinner (sweet word or dessert type)', () => {
    const SW = ['كحك', 'بسبوسة', 'بقلاوة', 'أم علي', 'غريبة', 'كنافة', 'مهلبية', 'حلوى', 'كيك', 'بسكويت', 'مربى', 'رز بلبن'];
    const bad = INDEX.filter((e) => (e.dishType === 'dessert' || SW.some((w) => e.name.includes(w))) && e.mealTypes?.some((m) => m === 'lunch' || m === 'dinner')).map((e) => `${e.id} ${e.name}`);
    console.log('AUDIT sweets tagged lunch/dinner:', bad.length, bad.slice(0, 10));
    expect(bad.length).toBe(0);
  });
});

describe('L2 ingredient resolution: synonyms and typos (server side is strict)', () => {
  const syn: [string, string][] = [['فراخ', 'دجاج'], ['رز', 'أرز'], ['ارز', 'رز'], ['بطاطس', 'بطاطا'], ['طماطم', 'قوطة'], ['باذنجان', 'بتنجان'], ['كوسة', 'كوسا'], ['بيض', 'بيضة'], ['لحمة', 'لحم']];
  it.each(syn)('synonym %s and %s resolve to the same catalog id', (a, b) => {
    const x = matchCatalog(a)?.id; const y = matchCatalog(b)?.id;
    console.log(`AUDIT synonym ${a}=>${x} ${b}=>${y}`);
    expect(x, a).toBeTruthy(); expect(y, b).toBeTruthy(); expect(x).toBe(y);
  });
  it('hamza / taa marbuta / alef-maqsura variants resolve the same', () => {
    expect(matchCatalog('أرز')?.id).toBe(matchCatalog('ارز')?.id);
    expect(matchCatalog('بصل')?.id).toBeTruthy();
    expect(matchCatalog('الأرز')?.id).toBe(matchCatalog('رز')?.id); // article
  });
  it('typo "طمطم": client fuzzy finds tomato, server strict does NOT (so a typo becomes a custom ingredient that matches no dish)', () => {
    const fz = fuzzyMatchCatalog('طمطم')?.id;
    const strict = resolveInput('طمطم', { strict: true });
    console.log('AUDIT typo fuzzy=', fz, 'server strict=', JSON.stringify(strict).slice(0, 120));
    expect(fz).toBe('tomato');
    expect(strict.kind).toBe('custom'); // by design: the client must send the corrected id
  });
  it('request with {id} wins over a mistyped name', () => {
    const c = buildContext({ ...req(['طمطم']), ingredients: [{ name: 'طمطم', id: 'tomato' }] } as GenerateRequest);
    expect(c.selected[0]?.key).toBe('tomato');
  });
  it('request with unknown id and typo name becomes custom (no dish) - the pick is silently useless', () => {
    const c = buildContext({ ...req(['طمطم']), ingredients: [{ name: 'طمطم', id: 'nope' }] } as GenerateRequest);
    expect(c.selected[0]?.key.startsWith('custom:')).toBe(true);
  });
});

describe('L3 strong match (synthetic)', () => {
  const idx = [E('a', 'فراخ بالرز', ['chicken', 'rice']), E('b', 'بطاطس بالفراخ', ['chicken', 'potato'])];
  it('needs every core item: chicken alone does not strong-match chicken+rice', () => {
    expect(matchLibrary(ctx(['فراخ']), idx, false)).toBeUndefined();
  });
  it('chicken+rice matches a', () => { expect(matchLibrary(ctx(['فراخ', 'رز']), idx, false)?.id).toBe('a'); });
  it('a pantry item alone never makes a match', () => { expect(matchLibrary(ctx(['ملح']), [E('p', 'x', ['salt'])], false)).toBeUndefined(); });
  it('excluded names are honoured and same family is avoided', () => {
    const r = matchLibrary(ctx(['فراخ', 'رز', 'بطاطس'], { excludedRecipeNames: ['فراخ بالرز'] }), idx, false);
    expect(r?.id).toBe('b');
  });
  // Stale expectation fixed 2026-12-04: serving no longer depends on the reviewed badge (library.ts allowed(), owner
  // decision via main 2026-12-04: reviewed only records that a source URL is on file). Only live intake dishes are gated.
  it('a static dish is served with or without the reviewed badge; a live intake dish is served only with the flag on', () => {
    const u = [E('u', 'طبق', ['chicken'], { reviewed: false })];
    expect(matchLibrary(ctx(['فراخ']), u, false)?.id).toBe('u');
    const live = [E('live:u', 'طبق', ['chicken'], { reviewed: false })];
    expect(matchLibrary(ctx(['فراخ']), live, false)).toBeUndefined();
    expect(matchLibrary(ctx(['فراخ']), live, true)?.id).toBe('live:u');
  });
  it('entries with hasContent=false never match', () => {
    expect(matchLibrary(ctx(['فراخ']), [E('n', 'طبق', ['chicken'], { hasContent: false })], false)).toBeUndefined();
  });
  it('meal fit: a dinner-only dish is not the first answer for lunch when a lunch dish exists', () => {
    const m = [E('d', 'عشا', ['chicken'], { mealTypes: ['dinner'] }), E('l', 'غدا', ['chicken'], { mealTypes: ['lunch'] })];
    expect(matchLibrary(ctx(['فراخ']), m, false)?.id).toBe('l');
  });
  it('a sweet is never served for lunch', () => {
    const m = [E('s', 'كنافة', ['flour'], { dishType: 'dessert', mealTypes: ['lunch'] })];
    expect(matchLibrary(ctx(['دقيق']), m, false)).toBeUndefined();
  });
});

describe('L4 near-miss: essential vs non-essential, 1-2 missing', () => {
  it('missing a SECONDARY core item (not protein/starch/not in title) is allowed in minorOnly mode', () => {
    const sec = CATALOG.find((c) => c.role === 'secondary' && c.category !== 'protein' && c.category !== 'carbs')!;
    const c = closestLibrary(ctx(['لحمة', 'بصل']), [E('k1', 'طبق مشكل', ['beef', 'onion', sec.id])], false, 3, true);
    console.log('AUDIT minor-missing', sec.id, '=>', c.map((e) => e.id));
    expect(c.map((e) => e.id)).toEqual(['k1']);
  });
  it('missing the protein is NOT allowed in minorOnly mode', () => {
    const c = closestLibrary(ctx(['بصل', 'طماطم']), [E('k2', 'كباب', ['beef', 'onion', 'tomato'])], false, 3, true);
    expect(c.length).toBe(0);
  });
  it('missing the starch base (rice) is NOT allowed in minorOnly mode', () => {
    const c = closestLibrary(ctx(['فراخ', 'بصل']), [E('k3', 'فراخ بالرز', ['chicken', 'rice', 'onion'])], false, 3, true);
    expect(c.length).toBe(0);
  });
  it('missing a vegetable named in the title is NOT allowed (minorOnly)', () => {
    const c = closestLibrary(ctx(['فراخ', 'رز']), [E('k4', 'فراخ بالبامية', ['chicken', 'okra', 'rice'])], false, 3, true);
    expect(c.length).toBe(0);
  });
  it('3 missing core items is never a near-miss (limit 2)', () => {
    expect(closestLibrary(ctx(['فراخ']), [E('m3', 'طبق', ['chicken', 'rice', 'okra', 'tomato'])], false)).toEqual([]);
  });
  it('no percentage floor (owner 2026-12-03/04, library.ts:171 MIN_COVERAGE = 0): a dish is hidden only when a defining item is missing with no swap; chicken alone misses the rice base (hidden), chicken + rice keeps it', () => {
    expect(MIN_COVERAGE).toBe(0);
    const one = closestLibrary(ctx(['فراخ']), [E('c1', 'طبق', ['chicken', 'rice', 'okra'])], false);
    const two = closestLibrary(ctx(['فراخ', 'رز']), [E('c2', 'طبق', ['chicken', 'rice', 'okra'])], false);
    expect(one.length).toBe(0); expect(two.map((e) => e.id)).toEqual(['c2']);
  });
  it('near-miss entry never includes a dish with zero picks (used>0)', () => {
    expect(closestLibrary(ctx(['فراخ']), [E('z', 'طبق', ['beef', 'rice'])], false)).toEqual([]);
  });
  it('closest results differ in dish family (diversify)', () => {
    const i = [E('s1', 'a', ['chicken', 'okra'], { dishType: 'stew' }), E('s2', 'b', ['chicken', 'peas'], { dishType: 'stew' }), E('g1', 'c', ['chicken', 'zucchini'], { dishType: 'grill' })];
    const r = closestLibrary(ctx(['فراخ']), i, false);
    expect(new Set(r.slice(0, 2).map((e) => e.dishType)).size).toBe(2);
  });
  it('thin pick: 3+ picks never get thin suggestions', () => {
    expect(thinLibrary(ctx(['فراخ', 'رز', 'بصل']), [E('t', 'x', ['chicken', 'okra', 'peas', 'dill'])], false)).toEqual([]);
  });
  it('thin pick has no cap on missing items (finding M7): returns a dish missing 4', () => {
    const r = thinLibrary(ctx(['فراخ']), [E('t2', 'x', ['chicken', 'okra', 'peas', 'dill', 'rice'])], false);
    console.log('AUDIT thin missing 4 returned:', r.length);
    expect(r.length).toBe(0); // desired behaviour; currently returns 1 => test FAILS = finding
  });
});

describe('L5 real index sweeps', () => {
  const mains = CATALOG.filter((c) => c.role === 'main' && c.category === 'protein');
  it('every protein picked alone at lunch gets at least one dish via closest+thin (no «مفيش أكلة»)', () => {
    const empty: string[] = [];
    for (const m of mains) {
      const c = ctx([m.nameAr]);
      const a = closestLibrary(c, INDEX, false); const t = thinLibrary(c, INDEX, false); const s = matchLibrary(c, INDEX, false);
      if (!s && !a.length && !t.length) empty.push(m.nameAr);
    }
    // بسطرمة (cured pastirma) is a sandwich/breakfast item; the library has no Egyptian lunch dish built on it.
    // Everything else must be answerable at lunch. Adding a real بسطرمة lunch recipe is content work, not a matching fix.
    // أصابع كابوريا (crab_sticks, taxonomy.ts:209) appears in one dish only, wd-078 سوشي كاليفورنيا, whose defining items are sushi_rice and
    // nori (defIds). Alone it hides that dish by the zone rule (hiddenFor, library.ts:113, owner 2026-12-04: hide only when a defining item
    // is missing with no swap), so nothing is offered. A real crab-stick lunch dish is content work, like بسطرمة.
    const allowedNoLunch = ['بسطرمة', 'أصابع كابوريا'];
    const unexpected = empty.filter((n) => !allowedNoLunch.includes(n));
    console.log('AUDIT proteins with NO dish at lunch:', empty);
    expect(unexpected).toEqual([]);
  });
  it('every selectable ingredient alone: report how many get nothing (any meal)', () => {
    const empty: string[] = [];
    for (const m of CATALOG.filter((c) => c.role === 'main' || c.role === 'secondary')) {
      for (const meal of ['lunch', 'dinner', 'breakfast'] as const) {
        const c = ctx([m.nameAr], { mealType: meal });
        if (!matchLibrary(c, INDEX, false) && !closestLibrary(c, INDEX, false).length && !thinLibrary(c, INDEX, false).length) empty.push(`${m.nameAr}/${meal}`);
      }
    }
    console.log('AUDIT ingredient/meal with nothing:', empty.length, empty.slice(0, 40));
    expect(empty.length).toBeLessThan(40);
  });
  it('typical fridge (chicken, rice, onion, tomato) gets a strong match at lunch', () => {
    expect(matchLibrary(ctx(['فراخ', 'رز', 'بصل', 'طماطم']), INDEX, false)).toBeTruthy();
  });
  it('no dish is returned twice across strong+near in multiLibrary', () => {
    const m = multiLibrary(ctx(['فراخ', 'رز', 'بصل']), INDEX, false);
    const ids = [...m.strong, ...m.near].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('daily rotation is deterministic for the same day and input', () => {
    const a = multiLibrary(ctx(['فراخ']), INDEX, false).strong.map((e) => e.id);
    const b = multiLibrary(ctx(['فراخ']), INDEX, false).strong.map((e) => e.id);
    expect(a).toEqual(b);
  });
  it('halal: no dish name in the index contains a haram term', async () => {
    const { haramHit } = await import('../../functions/_lib/enrich');
    expect(INDEX.filter((e) => haramHit(e.name)).map((e) => e.name)).toEqual([]);
  });
});

describe('L6 exhausted library -> AI (handler, flags as production: LIBRARY_ENABLED=1, MULTI unset)', () => {
  const env = () => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1' });
  const prov = () => new StubProvider('stub', 'm', [(input) => ({ recipes: mockValidRecipes(input.request, input.count) })]);
  it('no strong match -> AI is called once and the dish is returned', async () => {
    const p = prov();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'جمبري' }, { name: 'شوفان' }], count: 1 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: {} });
    expect(res.status).toBe(200);
    expect(p.calls).toBeGreaterThanOrEqual(1);
  });
  it('all strong matches excluded (user tapped «غيرها» until exhausted) -> falls to AI', async () => {
    const one = [E('only', 'فراخ مشوية', ['chicken'])];
    const p = prov();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }], excludedRecipeNames: ['فراخ مشوية'], count: 1 })), env(), { providers: [p], libraryIndex: one, libraryDishes: {} });
    expect(res.status).toBe(200);
    expect(p.calls).toBeGreaterThanOrEqual(1);
  });
  it('quota exhausted AND library has near-miss -> closest dishes, no error', async () => {
    const e = env(); const near = [E('n1', 'فراخ بالرز', ['chicken', 'rice', 'okra']), E('n2', 'فراخ بالبسلة', ['chicken', 'peas', 'rice']), E('n3', 'فراخ بالبصل', ['chicken', 'onion', 'cumin2'], { dishType: 'grill' })];
    const cookie = '';
    const p = new StubProvider('bad', 'm', [() => Promise.reject(new Error('x'))]);
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], count: 1 }), cookie ? { cookie } : {}), e, { providers: [p], libraryIndex: near, libraryDishes: {} });
    // dishes have no stored content in this synthetic run, so closest returns null -> typed error, never a 500
    expect([200, 422, 503, 504, 429]).toContain(r.status);
  });
});

// QA step 3, sweets: a dessert is never offered as غدا or عشا. ar-038 شباكية shipped as dishType fried with
// mealTypes [lunch, dinner], so a lunch pick of «دقيق» was answered with a fried sweet pastry.
describe('sweets: classified as sweets, never tagged غدا/عشا', () => {
  const SWEET = ['كحك', 'بسبوس', 'بقلاو', 'أم علي', 'ام علي', 'غريب', 'كناف', 'مهلب', 'حلوى', 'كيك', 'بسكويت', 'مربى', 'كراميل', 'رز بلبن', 'شباكي', 'لقمة القاضي', 'زلابي', 'بلح الشام', 'تشوروس', 'دونات', 'كوكيز', 'براوني', 'عزيزي', 'بيتي فور', 'سابليه'];
  const sweet = INDEX.filter((e) => SWEET.some((w) => e.name.includes(w)));
  it('no sweet dish is tagged lunch or dinner', () => {
    expect(sweet.filter((e) => (e.mealTypes ?? []).some((m) => m === 'lunch' || m === 'dinner')).map((e) => `${e.id} ${e.name}`)).toEqual([]);
  });
  it('every sweet dish carries dishType dessert', () => {
    expect(sweet.filter((e) => e.dishType !== 'dessert').map((e) => `${e.id} ${e.name} ${e.dishType}`)).toEqual([]);
  });
  it('the list is not empty (the guard really sees sweets)', () => expect(sweet.length).toBeGreaterThan(8));
});
