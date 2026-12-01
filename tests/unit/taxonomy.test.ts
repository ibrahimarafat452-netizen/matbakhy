import { describe, expect, it } from 'vitest';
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
  it('covers the product brief catalog', () => {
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
      'قرنبيط',
      'بروكلي',
      'فراخ',
      'لحمة',
      'لحمة مفرومة',
      'سمك',
      'تونة',
      'بيض',
      'فول',
      'عدس',
      'حمص',
      'رز',
      'مكرونة',
      'عيش',
      'شوفان',
      'دقيق',
      'لبن',
      'جبنة بيضاء',
      'جبنة رومي',
      'جبنة موتزاريلا',
      'زبادي',
      'قشطة',
      'ليمون',
      'مشروم',
      'زيتون',
      'ذرة',
      'طحينة',
    ])
      expect(matchCatalog(n), n).toBeDefined();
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
  it('proteins, carbs, dairy and main vegetables are main', () => {
    for (const i of CATALOG.filter((x) => ['protein', 'carbs', 'dairy'].includes(x.category)))
      expect(i.role, i.id).toBe('main');
    for (const i of CATALOG.filter((x) => x.category === 'vegetables')) expect(i.role, i.id).toBe('main');
    expect(roleOf('rice')).toBe('main');
    expect(roleOf('pasta')).toBe('main');
    expect(roleOf('flour')).toBe('main');
    expect(roleOf('oats')).toBe('main');
  });
  it('fresh tomato is main, tomato paste is a separate secondary entry', () => {
    expect(roleOf('tomato')).toBe('main');
    expect(roleOf('tomato_paste')).toBe('secondary');
    expect(matchCatalog('معجون طماطم')?.id).toBe('tomato_paste');
  });
  it('secondary list matches the spec', () => {
    for (const id of ['lemon', 'parsley', 'tomato_paste', 'fresh_herbs', 'olives', 'corn', 'tahini'])
      expect(roleOf(id), id).toBe('secondary');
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
