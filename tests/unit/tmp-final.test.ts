import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { matchOnPhone } from '../../src/lib/library/localMatch';
const RAW = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const TAGS = JSON.parse(readFileSync('public/library/tags.json', 'utf8')) as any[];
const T0 = new Map(TAGS.map((t: any) => [t.id, t]));
const INDEX = RAW.map((e: any) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min, healthy: T0.get(e.id)?.healthy }));
const PROTEINS = ['eggs', 'chicken', 'beef', 'fish', 'fava', 'lentils', 'chickpeas', 'white_beans', 'cheese', 'milk', 'minced_beef', 'liver', 'sausage', 'tuna', 'shrimp', 'duck', 'pigeon', 'trotters'];
const STARCH = new Set(['rice', 'pasta', 'bread', 'potato']);
const keyOf = (e: any): string => { const ids = e.allIds?.length ? e.allIds : e.coreIds; const p = ids.filter((i: string) => PROTEINS.includes(i)).sort(); return p.length ? p.join('+') + '|' + ids.filter((i: string) => STARCH.has(i)).sort().join('+') : ''; };
const FRIDGES: [string, string[], string][] = [
  ['fish', ['سمك', 'رز', 'بصل', 'طماطم', 'ليمون', 'كمون'], 'lunch'],
  ['bigbreakfast', ['بيض', 'عيش', 'رز', 'مكرونة', 'فول', 'طماطم', 'بصل', 'جبنة بيضاء', 'لبن'], 'breakfast'],
  ['chickenrice', ['فراخ', 'رز', 'بصل', 'طماطم'], 'lunch'],
  ['documented', ['فراخ', 'طماطم', 'بصل', 'فلفل', 'باذنجان', 'جزر', 'كوسة', 'رز', 'عيش', 'مكرونة', 'لبن'], 'lunch'],
  ['beef', ['لحمة', 'بصل', 'طماطم', 'رز'], 'dinner'],
  ['liver', ['كبدة', 'بصل', 'فلفل', 'عيش'], 'dinner'],
  ['eggs', ['بيض', 'جبنة بيضاء', 'عيش', 'طماطم'], 'breakfast'],
  ['pasta', ['مكرونة', 'طماطم', 'بصل', 'لحمة مفرومة'], 'lunch'],
  ['veg', ['بطاطس', 'بصل', 'طماطم', 'كوسة', 'جزر', 'فلفل'], 'lunch'],
  ['tuna', ['تونة', 'عيش', 'طماطم', 'ليمون'], 'lunch'],
];
const req = (names: string[], meal: string, step: number): any => ({ ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: meal, servings: 4, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], recentRecipeNames: [], count: 3, rotationStep: step });
it('final', () => {
  let pages = 0, bad = 0, fava = 0;
  for (const [label, names, meal] of FRIDGES) {
    const page = matchOnPhone(req(names, meal, 0), INDEX as never).ordered.slice(0, 15);
    if (label === 'bigbreakfast') fava = page.filter((e: any) => (e.coreIds ?? []).includes('fava')).length;
    for (let p = 0; p < page.length; p += 3) {
      const keys = page.slice(p, p + 3).map(keyOf).filter(Boolean);
      pages++;
      if (new Set(keys).size !== keys.length) bad++;
    }
  }
  const DOC = ['فراخ', 'طماطم', 'بصل', 'فلفل', 'باذنجان', 'جزر', 'كوسة', 'رز', 'عيش', 'مكرونة', 'لبن'];
  const pages10: string[][] = [];
  for (let step = 0; step < 10; step++) pages10.push(matchOnPhone(req(DOC, 'lunch', step), INDEX as never).ordered.slice(0, 15).map((e: any) => e.id));
  const ov = pages10.slice(1).map((p, i) => p.filter((id) => pages10[i]!.includes(id)).length);
  console.log('FINAL twinPages', bad, '/', pages, '=', Math.round((bad / pages) * 100) + '%', '| fava', fava, '| overlapMin', Math.min(...ov), '| overlaps', ov.join(','));
});
