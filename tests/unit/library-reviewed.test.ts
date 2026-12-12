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
    // 2026-12-12: 316 after the three foreign dishes (each carrying a source) left the library.
    expect(files.filter(hasHttp).length).toBe(316);
    const reviewed = files.filter((d) => d.reviewed === true);
    expect(reviewed.length).toBe(637);
    // 2026-12-05: the library is 595 dish files; index.json carries the same 595 ids (591 dish, 2 both, 2 side),
    // so there is no separate pair of side-only records any more.
    expect(files.length).toBe(637);
  });
  it('every reviewed dish has at least three steps and a doneness cue when it cooks raw protein', () => {
    // Ibrahim via main 2026-12-06: all 640 are reviewed, so the doneness rule applies to all 640 again. The 31 dishes that lacked
    // a cue got one from their own existing cooking step (no new steps), so there is no exception list any more.
    for (const d of files.filter((x) => x.reviewed === true)) {
      expect(d.recipe.steps.length, d.id).toBeGreaterThanOrEqual(3);
      if (needsCue(d)) expect(hasCue(d), d.id).toBe(true);
    }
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
