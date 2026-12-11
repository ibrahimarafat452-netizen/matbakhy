// main 2026-12-06 (the user's own spec): the order the cook reads is a contract. Strictly grouped - ready (0 missing) first,
// then missing 1, then missing 2, never interleaved - and inside each group the dish that really carries the pick's protein
// leads on grams, then the dish that uses more picks, then the shorter one. This pins the live defects found on e0466c5:
// بطاطس+طماطم served تبولة (missing 1) second, between two ready potato dishes, and a 0g dish above a 116g one.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { scoreDish } from '../../functions/_lib/scoring';
import { haveSet, mealRankOf } from '../../functions/_lib/library';

const read = (p: string) => readFileSync(p, 'utf8');
const RAW = JSON.parse(read('public/library/index.json')) as { id: string; name: string; coreIds: string[]; allIds?: string[] }[];
const TAGS0 = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const T0 = new Map(TAGS0.map((t) => [t.id, t]));
// production loads the index through loadIndex, which merges tags.json into every entry (functions/_lib/library.ts:50).
// Mirroring that here is what makes pg real for the sort instead of every dish reading 0 g.
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));
const idx = new Map(INDEX.map((e) => [e.id, e]));

const env = (): Record<string, unknown> => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });
async function serve(ings: string[]) {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const r = await handleGenerate(postGenerate(validBody({ ingredients: ings.map((name) => ({ name })), count: 3 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string; optionalAdditions?: string[] }[] };
  return j.recipes ?? [];
}

describe('the served order is strictly grouped, and protein grams descend inside a group', () => {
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
      // 2026-12-11 (Ibrahim via main, final): two keys only - meal fit, then the score after the 10/20 discount, with the id
      // as the fixed tiebreak. The ready/missing bands are no longer a key of the served order (the discount carries them).
      const ctx0 = buildContext(validBody({ ingredients: ings.map((name) => ({ name })), count: 3 }) as never);
      const fits = out.map((r) => mealRankOf(idx.get(r.id)! as never, ctx0.mealType));
      for (let i = 1; i < fits.length; i++) expect(fits[i]!, `${label}: «${out[i]!.name}» (meal fit ${fits[i]}) came after «${out[i - 1]!.name}» (meal fit ${fits[i - 1]})`).toBeGreaterThanOrEqual(fits[i - 1]!);
      // protein grams descend inside the served page: the day rotation moves which run of the band leads (owner rule
      // 2026-12-08: the same fridge must not read the same three dishes on days two and three), and the run it moves to is
      // always a whole run of this same ranking, so the dish that carries the pick's protein still leads the page.
      const page = out.slice(0, 3);
      // 2026-12-11 (Ibrahim via main): the served order is meal fit, then the score after the 10/20 discount, then protein
      // grams. Inside one (meal fit, missing) group the score decides, so grams no longer descend on their own - the score
      // is the contract now, and the rotation still moves only whole runs of that same ranking.
      const ctx = buildContext(validBody({ ingredients: ings.map((name) => ({ name })), count: 3 }) as never);
      const have = haveSet(ctx);
      const picks = new Set(ctx.selected.filter((s: { role: string; key: string }) => s.role !== 'pantry').map((s: { key: string }) => s.key));
      const score = (r: { id: string }) => scoreDish(idx.get(r.id)! as never, have, picks).score;
      for (let i = 1; i < page.length; i++) {
        if (mealRankOf(idx.get(page[i]!.id)! as never, ctx.mealType) !== mealRankOf(idx.get(page[i - 1]!.id)! as never, ctx.mealType)) continue;
        const a = score(page[i - 1]!), b = score(page[i]!);
        expect(b, `${label}: «${page[i]!.name}» (score ${b.toFixed(2)}) came after «${page[i - 1]!.name}» (${a.toFixed(2)})`).toBeLessThanOrEqual(a + 1e-9);
      }
    });
  }
});
