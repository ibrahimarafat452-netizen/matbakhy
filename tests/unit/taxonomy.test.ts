import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { TAXONOMY } from '../../src/contract/taxonomy';
import { INGREDIENT_PHOTOS } from '../../src/ui/mock/images';
import {
  CATALOG,
  CATEGORIES,
  getById,
  matchCatalog,
  resolveInput,
  roleOf,
  searchCatalog,
  selectable,
} from '../../src/lib/ingredients/taxonomy';
import { normalizeText } from '../../src/lib/ingredients/normalize';

describe('normalizeText', () => {
  it('strips tashkeel and tatweel', () => {
    expect(normalizeText('فَرَاخ')).toBe('فراخ');
    expect(normalizeText('بـطـاطس')).toBe('بطاطس');
  });
  it('unifies alef, ya and ta marbuta variants', () => {
    expect(normalizeText('أرز')).toBe(normalizeText('ارز'));
    expect(normalizeText('إيه')).toBe('ايه');
    expect(normalizeText('مكرونة')).toBe(normalizeText('مكرونه'));
    expect(normalizeText('على')).toBe('علي');
  });
  it('lowercases latin, trims and collapses spaces', () => {
    expect(normalizeText('  Chicken   BREAST ')).toBe('chicken breast');
  });
});

describe('catalog integrity', () => {
  it('ids are unique', () => {
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
  });
  it('no normalized name or alias maps to two ingredients', () => {
    const seen = new Map<string, string>();
    for (const i of CATALOG)
      for (const n of [i.nameAr, ...i.aliases]) {
        const k = normalizeText(n);
        const prev = seen.get(k);
        expect(prev === undefined || prev === i.id, `${k} used by ${prev} and ${i.id}`).toBe(true);
        seen.set(k, i.id);
      }
  });
  it('every ingredient has exactly one valid category', () => {
    for (const i of CATALOG) expect(CATEGORIES).toContain(i.category);
  });
  it('potato is in vegetables only', () => {
    expect(CATALOG.filter((i) => i.id === 'potato')).toHaveLength(1);
    expect(getById('potato')?.category).toBe('vegetables');
  });
  it('okra, shrimp and white beans are selectable main tiles with drawn art; garlic stays pantry', () => {
    for (const id of ['okra', 'shrimp', 'white_beans']) {
      expect(roleOf(id), id).toBe('main');
      expect(CATALOG.some((i) => i.id === id), id).toBe(true);
      expect(INGREDIENT_PHOTOS[id], id).toBe(`/art/ing/ing-${id}.webp`);
      expect(existsSync(`public/art/ing/ing-${id}.webp`), id).toBe(true);
    }
    expect(roleOf('garlic')).toBe('pantry');
    // 38 since 2026-12-07: minced_chicken «فراخ مفرومة» joined as a main protein (Ibrahim via main), so the
    // substitute pair with minced_beef has a name a cook can type. Was 37.
    // 40 since 2026-12-13: the liver round split «كبدة» into liver_beef «كبدة بقري» and liver_chicken «كبدة فراخ»
    // (Ibrahim via main: a recipe that names a type gets that type, a recipe that names none keeps the any-of).
    // The generic liver stays in the catalog, so a cook who picked «كبدة» still opens every liver dish. Was 38.
    expect(TAXONOMY.filter((t) => t.role === 'main').length).toBe(40);
  });
  it('covers the owner-approved v6.3 catalog (2026-12-02)', () => {
    // 155 entries: 37 main + 37 pantry (garlic is pantry) + 81 typing. Every name resolves through matchCatalog.
    for (const n of [
      'بطاطس',
      'طماطم',
      'بصل',
      'ثوم',
      'كوسة',
      'جزر',
      'خيار',
      'فلفل',
      'باذنجان',
      'بسلة',
      'فاصوليا',
      'سبانخ',
      'ملوخية',
      'كرنب',
      'فراخ',
      'لحمة',
      'لحمة مفرومة',
      'سمك',
      'تونة',
      'بيض',
      'فول',
      'عدس',
      'رز',
      'مكرونة',
      'عيش',
      'دقيق',
      'لبن',
      'جبنة بيضاء',
      'جبنة رومي',
      'جبنة موتزاريلا',
      'زبادي',
      'ليمون',
      'طحينة',
      'بقدونس',
      'صلصة طماطم',
      'سمنة',
      'مية',
      'ملح',
      'زيت',
      'فلفل أسود',
      'كمون',
      'كزبرة ناشفة',
      'شطة',
      'سكر',
      'خل',
      'بهارات',
      'جبنة قريش',
      'كبدة',
      'سجق',
      'بسطرمة',
      'قشطة',
      'زيت زيتون',
      'قرفة',
      'حبهان',
      'مرقة',
      'زبدة',
      'خميرة',
      // v6.3 additions (owner decisions 2/3/4, 2026-12-02): حمص/زيتون/ماء زهر/بروكلي back as typing; زعتر typing
      'نعناع',
      'حمص',
      'زيتون',
      'ماء زهر',
      'بروكلي',
      'زعتر',
      'كنافة',
      'بلطي',
    ])
      expect(matchCatalog(n), n).toBeDefined();
    // still out of the catalog entirely
    // مشروم/فطر back as typing 'mushroom' in v6
    for (const gone of ['ذرة']) expect(matchCatalog(gone), gone).toBeUndefined();
  });
});

describe('aliases and roles', () => {
  it('maps the spec examples to one canonical id', () => {
    expect(matchCatalog('دجاج')?.id).toBe('chicken');
    expect(matchCatalog('chicken')?.id).toBe('chicken');
    expect(matchCatalog('فراخ')?.id).toBe('chicken');
    expect(matchCatalog('لحم')?.id).toBe('beef');
    expect(matchCatalog('كندوز')?.id).toBe('beef');
    expect(matchCatalog('لحمة')?.id).toBe('beef');
    expect(matchCatalog('بطاطا')?.id).toBe('potato');
    expect(matchCatalog('باستا')?.id).toBe('pasta');
    expect(matchCatalog('مكرونة')?.id).toBe('pasta');
  });
  it('matches with the Arabic article and with tashkeel', () => {
    expect(matchCatalog('الفراخ')?.id).toBe('chicken');
    expect(matchCatalog('بَطَاطِس')?.id).toBe('potato');
  });
  it('does not match unrelated text', () => {
    expect(matchCatalog('كشري')).toBeUndefined();
    expect(matchCatalog('')).toBeUndefined();
  });
  it('proteins, carbs, dairy and vegetables are main (typing entries excepted, v4)', () => {
    for (const i of CATALOG.filter((x) => ['protein', 'carbs', 'dairy', 'vegetables'].includes(x.category) && x.role !== 'typing' && x.role !== 'secondary' && x.id !== 'garlic'))
      expect(i.role, i.id).toBe('main');
    expect(roleOf('garlic')).toBe('pantry'); // owner 2026-12-02: garlic is taken for granted, not a fridge chip
    expect(roleOf('rice')).toBe('main');
    expect(roleOf('pasta')).toBe('main');
    expect(roleOf('flour')).toBe('main');
    // 2026-12-11 (Ibrahim via main): قشطة is essential in 10 dishes, so it is a fridge chip now (secondary); صويا صوص joined
    // the picker for the same reason - it is the base of teriyaki and kecap manis.
    expect(roleOf('cream')).toBe('secondary');
    expect(roleOf('soy_sauce')).toBe('secondary');
  });
  it('fresh tomato is main; tomato paste is assumed-present pantry (v4)', () => {
    expect(roleOf('tomato')).toBe('main');
    expect(roleOf('tomato_paste')).toBe('pantry');
    expect(matchCatalog('معجون طماطم')?.id).toBe('tomato_paste');
  });
  it('typing entries match text only and never display (v4)', () => {
    for (const id of ['tahini', 'fresh_herbs']) {
      expect(roleOf(id), id).toBe('typing');
      expect(selectable().some((i) => i.id === id), id).toBe(false);
    }
    expect(matchCatalog('قشطة')?.id).toBe('cream');
    expect(matchCatalog('طحينة')?.id).toBe('tahini');
    // lemon/parsley/tomato paste moved to pantry in v4
    // olive and sesame oil joined the pantry set in v5 (owner rule: oil is assumed; QA 3 2026-12-05 «ناقصك زيت زيتون»)
    for (const id of ['lemon', 'parsley', 'tomato_paste', 'olive_oil', 'sesame_oil']) expect(roleOf(id), id).toBe('pantry');
  });
  it('pantry defaults exist and are not selectable chips', () => {
    for (const id of [
      'water',
      'salt',
      'oil',
      'black_pepper',
      'cumin',
      'dried_coriander',
      'chili',
      'sugar',
      'vinegar',
      'spices',
    ]) {
      expect(roleOf(id), id).toBe('pantry');
      expect(selectable().some((i) => i.id === id)).toBe(false);
    }
  });
  it('unknown id has no role', () => {
    expect(roleOf('nope')).toBeUndefined();
  });
});

describe('search', () => {
  it('finds by normalized name, alias and article', () => {
    expect(searchCatalog('ارز').map((i) => i.id)).toContain('rice');
    expect(searchCatalog('rice').map((i) => i.id)).toContain('rice');
    expect(searchCatalog('الجزر').map((i) => i.id)).toContain('carrot');
  });
  it('filters by category and returns everything selectable for an empty query', () => {
    expect(searchCatalog('', 'dairy').every((i) => i.category === 'dairy')).toBe(true);
    expect(searchCatalog('')).toHaveLength(selectable().length);
  });
});

describe('resolveInput (custom ingredients)', () => {
  it('alias hit resolves to the catalog entry (dedupe)', () => {
    const r = resolveInput('  دجاج ');
    expect(r.kind === 'catalog' && r.ingredient.id).toBe('chicken');
  });
  it('unmatched becomes a custom entry with a stable normalized id', () => {
    const a = resolveInput('كُرنب أحمر');
    const b = resolveInput('كرنب  احمر');
    expect(a.kind).toBe('custom');
    expect(b.kind).toBe('custom');
    if (a.kind === 'custom' && b.kind === 'custom') expect(a.id).toBe(b.id);
  });
  it('rejects empty or too short input and keeps only letters, digits, spaces, hyphen and apostrophe', () => {
    expect(resolveInput('').kind).toBe('invalid');
    expect(resolveInput(' ا ').kind).toBe('invalid');
    const r = resolveInput('<b>كشري</b>\u0000');
    expect(r.kind === 'custom' && r.nameAr).toBe('bكشريb');
  });
  it('truncates long input to 40 characters', () => {
    const r = resolveInput('ا'.repeat(100) + 'ب');
    expect(r.kind === 'custom' && r.nameAr.length).toBe(40);
  });
});
