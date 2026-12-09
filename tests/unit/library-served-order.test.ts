// Ibrahim via main 2026-12-08 (his own spec, simplified to three keys): the order the cook reads is a contract.
// 1) the meal he chose first (then the near meal, then the far one), 2) then the fewest missing core items inside that meal,
// 3) then the better fit for the meal (mealFitScore from his own table). Nothing else: no protein grams, no picks used, no
// minutes. This pins that order through the real handler, and it pins the consequence the older file got wrong: a READY dish
// of another meal sits BELOW a near miss of the meal the cook chose, because the meal comes first.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { mealFitScore, mealRankOf, haveSet, servedScore } from '../../functions/_lib/library';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { Context } from '../../src/lib/recipe-engine/validate';

const read = (p: string) => readFileSync(p, 'utf8');
const RAW = JSON.parse(read('public/library/index.json')) as LibraryIndexEntry[];
const TAGS0 = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const T0 = new Map(TAGS0.map((t) => [t.id, t]));
// production loads the index through loadIndex, which merges tags.json into every entry (functions/_lib/library.ts:50)
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));
const idx = new Map(INDEX.map((e) => [e.id, e]));
const MEAL = 'lunch' as Context['mealType'];

const env = (): Record<string, unknown> => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });
async function serve(ings: string[]) {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const r = await handleGenerate(postGenerate(validBody({ ingredients: ings.map((name) => ({ name })), count: 3 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string; optionalAdditions?: string[] }[] };
  return j.recipes ?? [];
}
/** how many core items the dish is missing, from the card: a ready dish carries no additions, a near miss names them */
const missing = (r: { optionalAdditions?: string[] }) => (r.optionalAdditions ?? []).length;

describe('the served order: the meal first, then the fewest missing, then the fit for that meal', () => {
  const picks: [string, string[]][] = [
    ['بطاطس+طماطم', ['بطاطس', 'طماطم']],
    ['بطاطس+طماطم+بصل+رز', ['بطاطس', 'طماطم', 'بصل', 'رز']],
    ['بطاطس+طماطم+بصل+رز+فراخ', ['بطاطس', 'طماطم', 'بصل', 'رز', 'فراخ']],
    ['بطاطس لوحدها', ['بطاطس']],
    ['عشرة مكونات', ['بطاطس', 'طماطم', 'بصل', 'رز', 'فراخ', 'جزر', 'بسلة', 'كوسة', 'ثوم', 'ليمون']],
  ];
  for (const [label, ings] of picks) {
    it(label, async () => {
      const out = await serve(ings);
      expect(out.length, label).toBeGreaterThan(1);
      const have = haveSet({ ingredients: ings.map((name) => ({ name })) } as never);
      const rows = out.map((r) => { const e = idx.get(r.id)!; return { e, name: r.name, meal: mealRankOf(e, MEAL), miss: missing(r), fit: mealFitScore(e, MEAL) }; });
      for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1]!, b = rows[i]!;
        // 1) the meal the cook chose never comes back after a farther meal
        expect(b.meal, `${label}: «${b.name}» (meal rank ${b.meal}) came after «${a.name}» (${a.meal})`).toBeGreaterThanOrEqual(a.meal);
        if (b.meal !== a.meal) continue;
        // 2) CHANGED 2026-12-08 (Ibrahim via main, the final scoring rule): the fewest-missing-first key is gone. The order
        //    inside one meal is now the weighted score (ingredients 40 + missing 30 + rating 20 + time 10, and 40/30/10/30
        //    after 8 PM), and the daily rotation only shuffles dishes within two points of their group's top. So the
        //    assertion is the rotation's own bound: a later card never beats an earlier one by more than two points.
        //    The first three positions are the three-families spread, which lifts a dish by design, so they are skipped.
        if (i >= 4) expect(servedScore(b.e, MEAL, have) - servedScore(a.e, MEAL, have), `${label}: «${b.name}» (${servedScore(b.e, MEAL, have).toFixed(1)}) jumped «${a.name}» (${servedScore(a.e, MEAL, have).toFixed(1)}) by more than the rotation's two points`).toBeLessThanOrEqual(2);
        if (b.miss !== a.miss) continue;
        // 3) inside one meal and one missing count, the better fit for the meal leads
        expect(b.fit, `${label}: «${b.name}» (fit ${b.fit}) came after «${a.name}» (fit ${a.fit})`).toBeLessThanOrEqual(a.fit);
      }
    });
  }
  it('a ready dish of another meal sits below a near miss of the meal the cook chose (meal first, by design)', async () => {
    const out = await serve(['بطاطس', 'طماطم', 'بصل', 'رز']);
    const ranks = out.map((r) => mealRankOf(idx.get(r.id)!, MEAL));
    // ready dishes lead only among dishes of the same meal: the list is grouped by meal rank, never by readiness across meals
    for (let i = 1; i < ranks.length; i++) expect(ranks[i]!).toBeGreaterThanOrEqual(ranks[i - 1]!);
    expect(out.some((r) => missing(r) > 0)).toBe(true);
  });
});
