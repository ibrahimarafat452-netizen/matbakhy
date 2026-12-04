import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { haramHit, inventDenied } from '../../functions/_lib/enrich';

/** Owner rule (Ibrahim, voice 2026-12-03 12:48): the app must never mention pork or anything haram,
 *  not one word. This test is the build gate: it walks every served dish, the library index and tags,
 *  the taxonomy and every user-facing source string, and fails on any blocked term.
 *  Arabic terms need word boundaries, otherwise «كبيرة» matches «بيرة». */
const AR = '\\u0600-\\u06FF';
const arw = (w: string) => `(?<![${AR}])${w}(?![${AR}])`;

const BLOCKED: Array<[string, RegExp]> = [
  ['pork', /\bpork\b|\bpig\b|\bpigs\b|\bswine\b|\bporcine\b|\bboar\b/i],
  ['pork-ar', new RegExp(arw('خنزير') + '|' + arw('خنزيرة') + '|' + arw('خنازير'))],
  ['ham', /\bham\b|\bhams\b/i],
  ['bacon', new RegExp('\\bbacon\\b|\\bbacons\\b|' + arw('لحم مقدد') + '|' + arw('مقدد') + '|' + arw('جامبون'), 'i')],
  ['cured-pork', /\blardons?\b|\bpancetta\b|\bprosciutto\b|\bguanciale\b|\bspeck\b|\bcoppa\b|\bnduja\b/i],
  ['salami', /\bsalami\b|\bpepperoni\b|\bchorizo\b|\bmortadella\b|\bsoppressata\b/i],
  ['pepperoni-ar', new RegExp(arw('ببروني') + '|' + arw('بيبروني'))],
  ['lard', /\blard\b/i],
  ['gelatin', new RegExp('\\bgelatine?\\b|' + arw('جيلاتين'), 'i')],
  ['alcohol', new RegExp('\\balcohol\\b|\\bwines?\\b|' + arw('نبيذ') + '|' + arw('بيرة') + '|' + arw('بيره') + '|\\bbeer\\b|\\blager\\b|\\bstout\\b', 'i')],
  ['spirits', /\brum\b|\bvodka\b|\bwhisk(e)?y\b|\bbrandy\b|\btequila\b|\bcognac\b|\bchampagne\b|\bsherry\b|\bmarsala\b|\bvermouth\b|\bliqueurs?\b|\bsake\b|\bmirin\b|\bouzo\b|\bgrappa\b|\bprosecco\b|\bcalvados\b|\bkirsch\b/i],
  ['vanilla-extract', new RegExp('vanilla extract|' + arw('مستخلص') + '\\s+' + arw('الفانيليا'), 'i')],
  ['blood-dish', /\bblood sausage\b|\bblack pudding\b/i],
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const libraryFiles = walk('public/library').filter((p) => p.endsWith('.json'));
const sourceFiles = walk('src').filter((p) => (/\.(ts|tsx)$/.test(p) || p.endsWith('.json')) && !p.includes('.test.'));

describe('halal blocklist', () => {
  it('no dish, index entry, tag, taxonomy entry or source string mentions a haram ingredient', () => {
    const offenders: string[] = [];
    for (const file of [...libraryFiles, ...sourceFiles]) {
      const text = readFileSync(file, 'utf8');
      for (const [name, re] of BLOCKED) {
        const m = text.match(re);
        if (m) offenders.push(`${file}: ${name} -> ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the carbonara carries no pork and names its halal substitute', () => {
    const dish = JSON.parse(readFileSync('public/library/dish/wd-004.json', 'utf8'));
    const all = JSON.stringify(dish);
    for (const [, re] of BLOCKED) expect(re.test(all)).toBe(false);
    expect(all).toMatch(/بسطرمة/);
    expect(all).toMatch(/تركي مدخن/);
  });

  it('every sausage dish says it is beef', () => {
    const ARW = (w: string) => new RegExp(`(?<![${AR}])${w}(?![${AR}])`);
    const sausages = libraryFiles
      .filter((p) => p.includes('/dish/'))
      .filter((p) => ARW('سجق').test(readFileSync(p, 'utf8')));
    expect(sausages.length).toBeGreaterThan(0);
    for (const file of sausages) {
      const dish = JSON.parse(readFileSync(file, 'utf8'));
      const ings: string = dish.recipe.ingredients.map((i: { name: string }) => i.name).join(' ');
      if (ARW('سجق').test(ings)) expect(ings, file).toMatch(/سجق بقري/);
    }
  });

  it('the live gate (haramHit) clears every served dish, name, ingredient and step', () => {
    // the same function chain.ts runs on every AI answer must also hold for the static library
    for (const file of readdirSync('public/library/dish').filter((f) => f.endsWith('.json'))) {
      const dish = JSON.parse(readFileSync(join('public/library/dish', file), 'utf8'));
      const text = [dish.name, dish.recipe.description ?? '', ...dish.recipe.ingredients.map((i: { name: string }) => i.name), ...dish.recipe.steps.map((s: { instruction: string }) => s.instruction)].join(' ');
      expect(haramHit(text), file).toBe(false);
    }
  });

  it('the invention deny list blocks haram terms without tripping on «كبيرة» or «خميرة»', () => {
    expect(haramHit('2 بصلة كبيرة')).toBe(false);
    expect(haramHit('خميرة طازجة')).toBe(false);
    expect(haramHit('معلقة كبيرة زيت')).toBe(false);
    expect(haramHit('100 جرام جامبون')).toBe(true);
    expect(haramHit('بيتزا بالببروني')).toBe(true);
    expect(haramHit('لحم مقدد')).toBe(true);
    expect(haramHit('بيتزا بالببروني')).toBe(true);
    expect(haramHit('كوب نبيذ')).toBe(true);
    expect(haramHit('صينية بيرة')).toBe(true);
    const ing = (name: string) => ({ name, quantity: null, unit: null, ingredientType: 'selected' as const, core: true, optional: false });
    const base = { description: 'طبق', mealType: 'lunch' as const, dishType: 'stew', servings: 2, prepTimeMinutes: 5, cookTimeMinutes: 10, totalTimeMinutes: 15, difficulty: 'easy' as const, steps: [{ order: 1, instruction: 'اطبخ' }], tips: [], optionalAdditions: [], matchedIngredients: [] };
    expect(inventDenied({ ...base, id: 'x', name: 'كاربونارا بالجامبون', ingredients: [ing('جامبون')] } as never)).toContain('DENY_PORK');
    expect(inventDenied({ ...base, id: 'x', name: 'فراخ بصلصة النبيذ', ingredients: [ing('نبيذ')] } as never)).toContain('DENY_ALCOHOL');
    expect(inventDenied({ ...base, id: 'x', name: 'صينية فراخ بالبطاطس', ingredients: [ing('بصلة كبيرة'), ing('فراخ')] } as never)).toEqual([]);
  });
});
