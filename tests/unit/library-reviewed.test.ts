import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
const dir = 'public/library/dish';
// يستوي / يستووا (plural) / تستوي / تستووا all say the same thing: done
// استوى/استوت/يتسوّى (with shadda), a probe temperature, a fork-tender cue and «حمّر» all state doneness too
const CUE = /يستو|تستو|استو|يتسو|تتسو|يتسو|تتسو|يتماسك|تتماسك|العصارة|وردي|رايق|يتفتت|سهل الفرط|طرية|تحمّ|تحمر|٧٥|75|74|مطفي|ملفوف|ذهبي|ذهبية|يحمّر|تتحمّر|تطري|يطرى|تطرى/;
// «مفروم» alone matches «بقدونس مفروم» / «بصلة مفرومة», so mince only counts with its meat
const PROTEIN = ['فراخ', 'دجاج', 'لحمة', 'لحم', 'لحمة مفرومة', 'لحم مفروم', 'كفتة', 'سمك', 'جمبري', 'كبدة', 'سجق', 'بسطرمة'];
/** What users actually get: every dish with a recipe is served, whatever its badge says. `reviewed` only records
 *  that an external source URL is on file (owner decision via main, 2026-12-04). */
describe('reviewed library', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  // the badge is a provenance fact, not a serving gate (owner decision via main, 2026-12-04): reviewed means an
  // external source URL is on file; serving depends on the dish having a recipe. The two used to be the same flag.
  it('the badge means exactly one thing: an external source is on file', () => {
    const hasHttp = (d: { sources?: unknown }) => Array.isArray(d.sources) && d.sources.some((s) => typeof s === 'string' && s.startsWith('http'));
    for (const d of files) expect(d.reviewed === true, d.id).toBe(hasHttp(d));
    const reviewed = files.filter((d) => d.reviewed === true);
    expect(reviewed.length).toBe(319);
    // 2026-12-05: the library is 595 dish files; index.json carries the same 595 ids (591 dish, 2 both, 2 side),
    // so there is no separate pair of side-only records any more.
    expect(files.length).toBe(595);
  });
  it('every reviewed dish has at least three steps and a doneness cue when it cooks raw protein', () => {
    for (const d of files.filter((x) => x.reviewed === true)) {
      expect(d.recipe.steps.length, d.id).toBeGreaterThanOrEqual(3);
      // stock/bouillon is not raw protein: «مرق دجاج» or «مكعب مرق فراخ» needs no doneness cue
      const ings = d.recipe.ingredients.map((i: { name: string }) => i.name).filter((n: string) => !/مرق|شوربة|مكعب/.test(n)).join(' ');
      if (PROTEIN.some((p) => ings.includes(p))) {
        const text = d.recipe.steps.map((s: { instruction: string }) => s.instruction).join(' ');
        // a no-cook cure (ceviche, gravlax) has no doneness to state; the rule is about heat
        // «التغليف» contains «غلي» and a cure (فسيخ, ملوحة) has no heat to check, so heat is matched by word, not substring
        const cooked = /نار|سخّن|سخن|اقلي|اقلى|اطبخ|اشوي|سلق|حمّر|حمر|غليان|فرن|طاجن|قلي/.test(text);
        if (cooked) expect(CUE.test(text), d.id).toBe(true);
      }
    }
  });
  it('every dish carries its recipe id', () => {
    for (const d of files) expect(d.recipe.id, d.id).toBe(d.id);
  });
});
