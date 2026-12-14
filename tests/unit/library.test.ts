// Pure library functions: strong match, closest options, dish loading, intake. No handler here (see
// tests/integration/library.test.ts).
import { describe, expect, it } from 'vitest';
import { closestLibrary, intakeLibrary, loadClosestDishes, loadLibraryDish, matchLibrary, missingCoreNames } from '../../functions/_lib/library';
import type { Env, KV } from '../../functions/_lib/types';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { Recipe } from '../../src/lib/recipe-engine/schema';
import { memKv } from '../helpers/kv';

const ctx = (keys: string[], excluded: string[] = []): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantryKeys: new Set(),
  servings: 2,
  quick: false,
  excluded,
});

const entry = (over: Partial<LibraryIndexEntry>): LibraryIndexEntry => ({
  id: 'd1', name: 'كشري', coreIds: ['rice', 'lentils'], reviewed: true, hasContent: true, ...over,
});

const aiRecipe = {
  name: 'كشري', description: 'كشري، طبق مصري', mealType: 'any', dishType: 'generic',
  servings: 4, prepTimeMinutes: 0, cookTimeMinutes: 0, totalTimeMinutes: 60, difficulty: 'medium',
  // a realistic dish: the draft gate (main 2026-12-04) refuses a one-ingredient, one-step record, so the fixture is a dish
  ingredients: [{ name: 'كوب أرز', quantity: null, unit: null, ingredientType: 'selected', core: true, optional: false }, { name: 'شعيرية', quantity: null, unit: null, ingredientType: 'selected', core: true, optional: false }],
  steps: [{ order: 1, instruction: 'اسلق الأرز في مية بملح.' }, { order: 2, instruction: 'حمر الشعيرية في السمن وضيفها على الأرز.' }],
  tips: [], optionalAdditions: [], matchedIngredients: [],
} as const;

const dishRecord = (id: string, over: Record<string, unknown> = {}) => ({
  id, name: 'كشري', recipe: { ...aiRecipe }, reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00.000Z', ...over,
});

const envWithKv = (kv?: KV): Env => ({ APP_ENV: 'test', QUOTA_KV: kv } as unknown as Env);

describe('matchLibrary (strong core match)', () => {
  it('matches only when every core id is selected', () => {
    const idx = [entry({})];
    expect(matchLibrary(ctx(['rice', 'lentils', 'onion']), idx, false)?.id).toBe('d1');
    expect(matchLibrary(ctx(['rice']), idx, false)).toBeUndefined();
  });
  it('never matches index-only entries (no dish content to serve)', () => {
    const idx = [entry({ hasContent: false })];
    expect(matchLibrary(ctx(['rice', 'lentils']), idx, false)).toBeUndefined();
  });
  it('live (KV-intake) entries are serveable without the hasContent flag', () => {
    const idx = [entry({ id: 'live:كشري', hasContent: undefined })];
    expect(matchLibrary(ctx(['rice', 'lentils']), idx, false)?.id).toBe('live:كشري');
  });
  it('never serves a live (AI-intake) dish before it is reviewed', () => {
    const idx = [entry({ id: 'live:كشري بلدي', name: 'كشري بلدي', reviewed: false, hasContent: undefined })];
    expect(matchLibrary(ctx(['rice', 'lentils']), idx, false)).toBeUndefined();
    // the staging preview flag is the only way to see it, and a reviewed dish wins over it either way
    expect(matchLibrary(ctx(['rice', 'lentils']), idx, true)?.id).toBe('live:كشري بلدي');
    const both = [entry({ id: 'live:كشري بلدي', name: 'كشري بلدي', reviewed: false, hasContent: undefined }), entry({ id: 'r1' })];
    expect(matchLibrary(ctx(['rice', 'lentils']), both, false)?.id).toBe('r1');
  });
  // 2026-12-06 meal ordering: iconRank replaced the reviewed flag as the quality key, so the badge no longer ranks a dish.
  // It still does not gate one, except on the live intake tier (owner decision via main, 2026-12-04).
  it('ranks by icon rank, not the reviewed flag, still serves an unreviewed static dish, and keeps the live intake gate closed', () => {
    const idx = [
      entry({ id: 'zz-999', name: 'أ', reviewed: true }), // reviewed, but filler: iconRank 0
      entry({ id: 'eg-001', name: 'ب', reviewed: false }), // فول مدمس: tier 3, and no source URL on file
    ];
    expect(matchLibrary(ctx(['rice', 'lentils']), idx, true)?.id).toBe('eg-001');
    expect(matchLibrary(ctx(['rice', 'lentils']), [entry({ id: 'u1', reviewed: false })], false)?.id).toBe('u1');
    expect(matchLibrary(ctx(['rice', 'lentils']), [entry({ id: 'live:u1', reviewed: false })], false)).toBeUndefined();
  });
  it('honours excluded dish names', () => {
    const idx = [entry({})];
    expect(matchLibrary(ctx(['rice', 'lentils'], ['كشري']), idx, false)).toBeUndefined();
  });
});

describe('closestLibrary (missing <= 2 cores)', () => {
  it('returns dishes missing 1-2 cores with at least one core present, ranked fewest-missing first', () => {
    const idx = [
      // 2026-12-11 (Ibrahim via main): فول is a protein, so it is defining by rule and a dish missing it is hidden, not
      // "closest". The fixtures miss a vegetable instead, which is what the missing-1 / missing-2 zones are about.
      // 2026-12-11 (main): tomato and onion are assumed in every kitchen now, so the fixtures miss vegetables that really are
      // missing (cucumber, pepper, eggplant) - the zones are about what the cook does not have.
      entry({ id: 'miss2', coreIds: ['rice', 'lentils', 'zucchini', 'cucumber'], defIds: ['rice', 'lentils'] }),
      entry({ id: 'miss1', coreIds: ['rice', 'lentils', 'zucchini'], defIds: ['rice', 'lentils'] }),
      entry({ id: 'miss3', coreIds: ['rice', 'lentils', 'zucchini', 'cucumber', 'pepper'], defIds: ['rice', 'lentils'] }),
      entry({ id: 'none', coreIds: ['zucchini', 'cucumber'] }),
      entry({ id: 'strong', coreIds: ['rice', 'lentils'] }),
    ];
    const ids = closestLibrary(ctx(['rice', 'lentils']), idx, false).map((e) => e.id);
    // 1 missing, then 2 missing; a dish missing 3+ is never served from the library (owner ruling 2026-12-04, MAX_MISSING);
    // none shares no pick and strong is not "closest"
    expect(ids).toEqual(['miss1', 'miss2']);
    expect(ids).not.toContain('miss3');
  });
  it('limits to 3 and skips index-only entries', () => {
    // 2026-12-11 (Ibrahim via main): an id the catalog does not know counts as defining, so the missing core is a vegetable
    // here - which is the case the closest zones are about anyway.
    const veg = ['zucchini', 'eggplant', 'carrot', 'peas'];
    const idx = veg.map((v, n) => entry({ id: `c${n + 1}`, coreIds: ['rice', 'lentils', v], defIds: ['rice', 'lentils'] }));
    idx[3]!.hasContent = false;
    expect(closestLibrary(ctx(['rice', 'lentils']), idx, false).map((e) => e.id)).toEqual(['c1', 'c2', 'c3']);
  });
});

describe('closest guard: pantry items never count as overlap', () => {
  it('a selected pantry item (lemon) alone matches nothing; a main ingredient does', () => {
    // the two unknown ids would be defining by rule, so the second core is a catalog vegetable instead
    const idx = [entry({ id: 'a', coreIds: ['fava', 'lemon', 'zucchini', 'carrot'], defIds: ['fava'] })];
    const pantryOnly: Context = { ...ctx([]), selected: [{ key: 'lemon', role: 'pantry', nameAr: 'ليمون' }] };
    expect(closestLibrary(pantryOnly, idx, false)).toEqual([]);
    expect(matchLibrary(pantryOnly, idx, false)).toBeUndefined();
    expect(closestLibrary(ctx(['fava']), idx, false).map((e) => e.id)).toEqual(['a']);
  });
});

describe('loadLibraryDish', () => {
  it('serves a valid hook dish as unknown; null on missing or invalid data', async () => {
    const env = envWithKv(memKv());
    const good = await loadLibraryDish(env, 'd1', { d1: dishRecord('d1') });
    expect(good?.matchStatus).toBe('unknown');
    expect(good?.id).toBe('d1');
    expect(await loadLibraryDish(env, 'nope', { d1: dishRecord('d1') })).toBeNull();
    expect(await loadLibraryDish(env, 'bad', { bad: { id: 'bad' } })).toBeNull();
  });
  it('reads the live tier from KV (lib:dish:<id>)', async () => {
    const kv = memKv();
    await kv.put('lib:dish:d1', JSON.stringify(dishRecord('d1')));
    const r = await loadLibraryDish(envWithKv(kv), 'd1');
    expect(r?.name).toBe('كشري');
  });
});

describe('loadClosestDishes', () => {
  it('marks needs_small_addition and lists the missing core names in Arabic', async () => {
    const env = envWithKv(memKv());
    const entries = [entry({ coreIds: ['rice', 'lentils', 'fava', 'custom:بهارات مشكلة'] })];
    const out = await loadClosestDishes(env, entries, ctx(['rice', 'lentils']), { d1: dishRecord('d1') });
    expect(out).toHaveLength(1);
    expect(out[0]!.matchStatus).toBe('needs_small_addition');
    expect(out[0]!.matchedIngredients).toEqual(['rice', 'lentils']);
    expect(out[0]!.optionalAdditions).toEqual(['فول', 'بهارات مشكلة']); // taxonomy nameAr + custom name verbatim
  });
});

describe('intakeLibrary', () => {
  it('stores a new dish (2 KV writes) and dedupes by normalized name; best-effort without KV', async () => {
    const kv = memKv();
    const recipe = { ...aiRecipe, id: 'x', name: 'أرز بالخلطة', matchStatus: 'fully_matched' } as unknown as Recipe;
    const added = await intakeLibrary(kv, [], [recipe], Date.now());
    expect(added).toBe(1);
    const idx = JSON.parse((await kv.get('lib:index'))!) as LibraryIndexEntry[];
    expect(idx).toHaveLength(1);
    expect(idx[0]!.reviewed).toBe(false);
    // one batch key per generation (free-tier write budget), never a per-dish key
    expect(idx[0]!.batch).toBeTruthy();
    expect(await kv.get(`lib:dish:${idx[0]!.id}`)).toBeFalsy();
    const batch = JSON.parse((await kv.get(`lib:batch:${idx[0]!.batch}`))!) as Record<string, { id: string; reviewed: boolean; source: string; sources?: string[] }>;
    expect(batch[idx[0]!.id]!.id).toBe(idx[0]!.id);
    expect(batch[idx[0]!.id]!.reviewed).toBe(false);
    expect(batch[idx[0]!.id]!.source).toBe('live');
    expect(batch[idx[0]!.id]!.sources).toBeUndefined();
    expect(await intakeLibrary(kv, idx, [recipe], Date.now())).toBe(0); // same name again -> no-op
    // owner 6:30 AM: coreIds come from the AI core tag, not the ingredient type
    const tagged = { ...aiRecipe, id: 'y', name: 'شوربة عدس', matchStatus: 'fully_matched',
      ingredients: aiRecipe.ingredients.map((i, n) => n === 0 ? { ...i, ingredientType: 'pantry' as const, core: true } : { ...i, core: false }) } as unknown as Recipe;
    const added2 = await intakeLibrary(kv, idx, [tagged], Date.now());
    expect(added2).toBe(1);
    const idx2 = JSON.parse((await kv.get('lib:index'))!) as LibraryIndexEntry[];
    expect(idx2.find((e) => e.name === 'شوربة عدس')?.coreIds.length).toBe(1);
    expect(await intakeLibrary(undefined, [], [recipe], Date.now())).toBe(0);
  });
});

describe('meat-optional flag (owner 6:00 AM: no source display, meat card stays)', () => {
  it('passes through the stored dish to the served recipe', async () => {
    const env = envWithKv(memKv());
    const rec = dishRecord('d1', { recipe: { ...aiRecipe, meatOptional: true } });
    const r = await loadLibraryDish(env, 'd1', { d1: rec });
    expect(r?.meatOptional).toBe(true);
  });
});

describe('variety, meal fit, memory, pantry (owner 2026-12-02 9:25)', () => {
  const mk = (id: string, name: string, coreIds: string[], dishType: LibraryIndexEntry['dishType'], mealTypes?: LibraryIndexEntry['mealTypes']): LibraryIndexEntry =>
    ({ id, name, coreIds, reviewed: true, hasContent: true, dishType, mealTypes });
  const c = (keys: string[], over: Partial<Context> = {}): Context => ({ selected: keys.map((k) => ({ key: k, role: 'main' as const, nameAr: k })), pantryKeys: new Set(), servings: 2, quick: false, excluded: [], ...over });
  const idx = [
    mk('s1', 'يخنة ١', ['rice', 'onion'], 'stew', ['lunch']), mk('s2', 'يخنة ٢', ['rice', 'onion'], 'stew', ['lunch']),
    mk('p1', 'مكرونة ١', ['pasta', 'onion'], 'pasta', ['lunch', 'dinner']), mk('e1', 'بيض ١', ['eggs', 'onion'], 'eggs', ['breakfast', 'dinner']),
    mk('f1', 'فول ١', ['fava', 'onion'], 'legumes', ['breakfast']), mk('d1', 'حلو ١', ['flour', 'milk'], 'dessert', ['snack']),
    mk('g1', 'سلطة ثوم', ['tomato', 'garlic'], 'salad', ['lunch']),
  ];
  it('only serves dishes that fit the requested meal', () => {
    const near = closestLibrary(c(['rice', 'pasta', 'eggs', 'fava'], { mealType: 'breakfast' }), idx, false);
    for (const e of near) expect(e.mealTypes).toContain('breakfast');
    expect(closestLibrary(c(['rice', 'pasta', 'eggs'], { mealType: 'dinner' }), idx, false).map((e) => e.id)).not.toContain('s1');
    // a dessert is never served as lunch, even when it uses both picks (a wrong dish is worse than none)
    expect(matchLibrary(c(['flour', 'milk'], { mealType: 'lunch' }), idx, false)).toBeUndefined();
    // owner 2026-12-05: a dessert is a name-search dish only, so «لقمة خفيفة» no longer serves it either
    expect(matchLibrary(c(['flour', 'milk'], { mealType: 'snack' }), idx, false)?.id).toBeUndefined();
  });
  it('three closest results differ in dish family', () => {
    const near = closestLibrary(c(['rice', 'pasta', 'eggs'], { mealType: 'any' }), idx, false);
    const types = near.map((e) => e.dishType);
    expect(new Set(types).size).toBe(types.length);
  });
  it('what was served recently no longer moves the page - the rotation step does (Ibrahim via main 2026-12-14, point 4)', () => {
    // This case used to read «recently served dishes are avoided when alternatives exist»: the day's answer moved because
    // the phone had already shown a dish, so opening the same page twice on the same day gave two different fifteens.
    // Point 4 binds the page to the Cairo date and the step, so `recent` is no longer an ordering key: the same fridge
    // answers the same dish whether nothing, one dish or two were shown. What turns the page is the rotation step.
    const fresh = matchLibrary(c(['rice', 'onion'], {}), idx, false)?.id;
    expect(matchLibrary(c(['rice', 'onion'], { recent: ['يخنة ١'] }), idx, false)?.id).toBe(fresh);
    expect(matchLibrary(c(['rice', 'onion'], { recent: ['يخنة ١', 'يخنة ٢'] }), idx, false)?.id).toBe(fresh);
  });
  it('garlic (pantry) never blocks a dish', () => {
    expect(matchLibrary(c(['tomato']), idx, false)?.id).toBe('g1');
  });
  it('the next pick avoids the dish family already shown this round', () => {
    expect(matchLibrary(c(['rice', 'pasta', 'onion'], { excluded: ['يخنة ١'] }), idx, false)?.dishType).not.toBe('stew');
  });
});

describe('missing core names (QA round 9)', () => {
  it('drops an id the taxonomy cannot name instead of printing it raw', () => {
    expect(missingCoreNames(['dried_lime', 'okra'], 'أي حاجة')).toEqual(['بامية']);
  });
  it('drops a missing name that is already inside the dish name', () => {
    expect(missingCoreNames(['molokhia'], 'ملوخية بالطشة')).toEqual([]);
    expect(missingCoreNames(['okra'], 'بامية بالطماطم')).toEqual([]);
  });
  it('keeps a real missing name in Arabic, once, and in order', () => {
    expect(missingCoreNames(['okra', 'okra', 'tomato'], 'طاجن')).toEqual(['بامية', 'طماطم']);
  });
});
