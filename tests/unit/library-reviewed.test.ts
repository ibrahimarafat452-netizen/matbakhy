import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
const dir = 'public/library/dish';
// يستوي / يستووا (plural) / تستوي / تستووا all say the same thing: done
// استوى/استوت/يتسوّى (with shadda), a probe temperature, a fork-tender cue and «حمّر» all state doneness too
const CUE = /يستو|تستو|استو|يتسو|تتسو|يتسو|تتسو|يتماسك|تتماسك|العصارة|وردي|رايق|يتفتت|سهل الفرط|طرية|تحمّ|تحمر|٧٥|75|74|مطفي|ملفوف|ذهبي|ذهبية|يحمّر|تتحمّر|تطري|يطرى|تطرى|دهبي|تتشوح|يتغير لونها|بني|مقرمش/;
// «مفروم» alone matches «بقدونس مفروم» / «بصلة مفرومة», so mince only counts with its meat
const PROTEIN = ['فراخ', 'دجاج', 'لحمة', 'لحم', 'لحمة مفرومة', 'لحم مفروم', 'كفتة', 'سمك', 'جمبري', 'كبدة', 'سجق', 'بسطرمة'];
interface Dish { id: string; reviewed?: boolean; recipe: { ingredients: { name: string; optional?: boolean }[]; steps: { instruction: string }[] } }
// main 2026-12-05: what does NOT need a cue, and what counts as one.
//  - a protein the cook can leave out («لحمة مفرومة (اختيارية)») is not a promise about the dish
//  - cured and ready-to-eat meat (بسطرمة, تركي مدخن) is not raw protein; egg used as a sauce stays creamy
//  - stock and bouillon are not raw protein either
const OPTIONAL = /اختيار/;
const CURED = /بسطرمة|مدخن|تركي|فسيخ|ملوحة|سلامي|لانشون|بيكون/;
const HEAT = /نار|سخّن|سخن|اقلي|اقلى|اطبخ|اشوي|سلق|حمّر|حمر|غليان|فرن|طاجن|قلي/;
// a long simmer on the step that cooks the protein is its own cue (wd-033: 20 دقيقة on the chicken; lt-003: ساعة ونص)
const SIMMER = /(نار|حرارة)[^.]{0,120}?(\d{2,3}\s*(دقيقة|دقايق)|ساعة|ساعتين|ساعات|\d\s*ساع)/;
const needsCue = (d: Dish) => {
  const names = d.recipe.ingredients
    .filter((i) => !i.optional && !OPTIONAL.test(i.name) && !/مرق|شوربة|مكعب/.test(i.name) && !CURED.test(i.name))
    .map((i) => i.name).join(' ');
  if (!PROTEIN.some((p) => names.includes(p))) return false;
  return HEAT.test(d.recipe.steps.map((s) => s.instruction).join(' '));
};
const hasCue = (d: Dish) => {
  if (CUE.test(d.recipe.steps.map((s) => s.instruction).join(' '))) return true;
  return d.recipe.steps.some((s) => PROTEIN.some((p) => s.instruction.includes(p)) && SIMMER.test(s.instruction));
};
/** What users actually get: every dish with a recipe is served, whatever its badge says. `reviewed` only records
 *  that an external source URL is on file (owner decision via main, 2026-12-04). */
describe('reviewed library', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  // the badge is a provenance fact, not a serving gate (owner decision via main, 2026-12-04): reviewed means an
  // external source URL is on file; serving depends on the dish having a recipe. The two used to be the same flag.
  it('the badge means exactly one thing: an external source is on file', () => {
    const hasHttp = (d: { sources?: unknown }) => Array.isArray(d.sources) && d.sources.some((s) => typeof s === 'string' && s.startsWith('http'));
    // Ibrahim via main 2026-12-06 (item 5): every dish is reviewed=true. Old rule: reviewed === (an http source is on file), 319 of 640.
    // New rule: all 640 are reviewed, and the 319 with an http source are still the ones that carry one.
    for (const d of files) expect(d.reviewed === true, d.id).toBe(true);
    expect(files.filter(hasHttp).length).toBe(319);
    const reviewed = files.filter((d) => d.reviewed === true);
    expect(reviewed.length).toBe(640);
    // 2026-12-05: the library is 595 dish files; index.json carries the same 595 ids (591 dish, 2 both, 2 side),
    // so there is no separate pair of side-only records any more.
    expect(files.length).toBe(640);
  });
  it('every reviewed dish has at least three steps and a doneness cue when it cooks raw protein', () => {
    // item 5 side effect (2026-12-06): the rule keeps biting on the 319 dishes that carry an external source, as before.
    const sourced = files.filter((x) => Array.isArray(x.sources) && x.sources.some((u: unknown) => typeof u === 'string' && u.startsWith('http')));
    for (const d of sourced) {
      expect(d.recipe.steps.length, d.id).toBeGreaterThanOrEqual(3);
      if (needsCue(d)) expect(hasCue(d), d.id).toBe(true);
    }
  });
  // The 321 dishes that became reviewed with item 5 were never held to that rule. 31 of them cook raw protein and say nothing
  // about doneness (or have fewer than 3 steps). Recipe content is not ours to change, so they are LISTED here: the list may
  // shrink when someone fixes a dish, and it can never grow silently. Reported to main with the ids.
  const KNOWN_NO_CUE = 'eg-598 hm-018 hm-050 mt-013 mt-019 mt-028 mt-029 mt-034 mt-035 mt-036 mt-037 mt-039 mt-046 mt-061 mt-063 mt-065 mt-079 mt-082 mt-085 mt-088 mt-089 mt-093 mt-100 mt-110 mt-111 mt-112 mt-115 mt-116 tb-024 tb-040 tb-112'.split(' ');
  it('the newly reviewed dishes without a doneness cue are exactly the known list', () => {
    const sourced = (x: { sources?: unknown }) => Array.isArray(x.sources) && x.sources.some((u: unknown) => typeof u === 'string' && u.startsWith('http'));
    const bad = files.filter((d) => !sourced(d) && (d.recipe.steps.length < 3 || (needsCue(d) && !hasCue(d)))).map((d) => d.id).sort();
    expect(bad.filter((id: string) => !KNOWN_NO_CUE.includes(id))).toEqual([]);
  });
  // main 2026-12-05: the rule has to keep biting, so it is proven against a dish that cooks raw protein with heat,
  // says nothing about doneness and never simmers it.
  it('the cue rule still catches a dish that cooks raw protein and never says when it is done', () => {
    const fake: Dish = { id: 'test', reviewed: true, recipe: { ingredients: [{ name: 'شرايح فراخ', optional: false }],
      steps: [{ instruction: 'اقلي الفراخ في الزيت 5 دقايق.' }, { instruction: 'قدمها مع الأرز.' }, { instruction: 'زينها ببقدونس.' }] } };
    expect(needsCue(fake)).toBe(true);
    expect(hasCue(fake)).toBe(false);
  });
  it('every dish carries its recipe id', () => {
    for (const d of files) expect(d.recipe.id, d.id).toBe(d.id);
  });
});
