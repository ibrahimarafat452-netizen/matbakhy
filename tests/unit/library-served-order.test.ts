// main 2026-12-06 (the user's own spec): the order the cook reads is a contract. Strictly grouped - ready (0 missing) first,
// then missing 1, then missing 2, never interleaved - and inside each group the dish that really carries the pick's protein
// leads on grams, then the dish that uses more picks, then the shorter one. This pins the live defects found on e0466c5:
// بطاطس+طماطم served تبولة (missing 1) second, between two ready potato dishes, and a 0g dish above a 116g one.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';

const read = (p: string) => readFileSync(p, 'utf8');
const RAW = JSON.parse(read('public/library/index.json')) as { id: string; name: string; coreIds: string[]; allIds?: string[] }[];
const TAGS0 = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const T0 = new Map(TAGS0.map((t) => [t.id, t]));
// production loads the index through loadIndex, which merges tags.json into every entry (functions/_lib/library.ts:50).
// Mirroring that here is what makes pg real for the sort instead of every dish reading 0 g.
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));
const TAGS = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const tag = new Map(TAGS.map((t) => [t.id, t]));
const idx = new Map(INDEX.map((e) => [e.id, e]));

const env = (): Record<string, unknown> => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });
async function serve(ings: string[]) {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const r = await handleGenerate(postGenerate(validBody({ ingredients: ings.map((name) => ({ name })), count: 3 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string; optionalAdditions?: string[] }[] };
  return j.recipes ?? [];
}
const missing = (r: { id: string; optionalAdditions?: string[] }) => {
  const e = idx.get(r.id);
  const all = e ? (e.allIds ?? e.coreIds) : [];
  return (r.optionalAdditions ?? []).length || (all.length ? 0 : 0);
};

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
      const miss = out.map((r) => missing(r));
      // grouping: never a 1 before a 0, never a 2 before a 1
      for (let i = 1; i < miss.length; i++) expect(miss[i]!, `${label}: «${out[i]!.name}» (${miss[i]} missing) came after «${out[i - 1]!.name}» (${miss[i - 1]} missing)`).toBeGreaterThanOrEqual(miss[i - 1]!);
      // protein grams descend inside the served page: the day rotation moves which run of the band leads (owner rule
      // 2026-12-08: the same fridge must not read the same three dishes on days two and three), and the run it moves to is
      // always a whole run of this same ranking, so the dish that carries the pick's protein still leads the page.
      const page = out.slice(0, 3);
      for (let i = 1; i < page.length; i++) {
        if (missing(page[i]!) !== missing(page[i - 1]!)) continue;
        const a = tag.get(page[i - 1]!.id)?.pg ?? 0, b = tag.get(page[i]!.id)?.pg ?? 0;
        expect(b, `${label}: «${page[i]!.name}» (${b}g) came after «${page[i - 1]!.name}» (${a}g)`).toBeLessThanOrEqual(a);
      }
    });
  }
});
