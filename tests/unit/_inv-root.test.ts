import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { CATALOG } from '../../src/lib/ingredients/taxonomy';
import { mealRankOf } from '../../functions/_lib/library';
import { resetAllGateMemory } from '../../functions/_lib/quota';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { KV } from '../../functions/_lib/types';

const read = (p: string) => readFileSync(p, 'utf8');
const RAW = JSON.parse(read('public/library/index.json')) as LibraryIndexEntry[];
const TAGS0 = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const T0 = new Map(TAGS0.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));
const ENTRY = new Map(INDEX.map((e) => [e.id, e]));
const PANTRY = new Set(CATALOG.filter((i) => i.role === 'pantry').map((i) => i.id));
const POOL = CATALOG.filter((i) => i.role !== 'pantry').map((i) => ({ id: i.id, name: i.nameAr }));
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const env = (kv: KV): Record<string, unknown> => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });
let deviceSeq = 0;

async function serve(picks: { id: string; name: string }[], mealType: string) {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  resetAllGateMemory();
  const r = await handleGenerate(postGenerate(validBody({ ingredients: picks, mealType }), { cookie: `loqma_did=inv3-${++deviceSeq}` }), env(memKv()), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES, now: () => Date.parse('2026-12-08T14:00:00+02:00') } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string }[] };
  return j.recipes ?? [];
}

const keyOf = (id: string, meal: string, have: Set<string>): [number, number] => {
  const e = ENTRY.get(id);
  if (!e) return [-1, -1];
  return [mealRankOf(e, meal as never), (e.coreIds ?? []).filter((x) => !have.has(x)).length];
};
const descents = (ks: [number, number][]) => ks.map((k, i) => (i > 0 && (k[0] < ks[i - 1]![0] || (k[0] === ks[i - 1]![0] && k[1] < ks[i - 1]![1])) ? i : -1)).filter((i) => i >= 0);

describe('the residual inversions, bucketed', () => {
  it('900 cases', async () => {
    const MEALS = ['breakfast', 'lunch', 'dinner'];
    const out = { cases: 0, pagesWithAnInversion: 0, seededFifthCard: 0, residual: 0, residualShortPage: 0, residualMealDescent: 0, residualLevelDescent: 0, residualFullPage: 0, picksHistogram: {} as Record<string, number> };
    const samples: string[] = [];
    for (let s = 1; s <= 300; s++) {
      const rand = rng(s);
      const n = 1 + Math.floor(rand() * 12);
      const picks: { id: string; name: string }[] = [];
      const used = new Set<string>();
      while (picks.length < n) { const c = POOL[Math.floor(rand() * POOL.length)]!; if (!used.has(c.id)) { used.add(c.id); picks.push(c); } }
      const have = new Set<string>([...picks.map((x) => x.id), ...PANTRY]);
      for (const meal of MEALS) {
        const got = await serve(picks, meal);
        out.cases++;
        if (!got.length) continue;
        const ks = got.map((x) => keyOf(x.id, meal, have));
        const d = descents(ks);
        if (!d.length) continue;
        out.pagesWithAnInversion++;
        const rest = descents(ks.filter((_, i) => i !== 4));
        if (d.every((i) => i === 5) && !rest.length) { out.seededFifthCard++; continue; }
        out.residual++;
        const short = got.length < 5;
        if (short) out.residualShortPage++; else out.residualFullPage++;
        const mealDesc = d.some((i) => ks[i]![0] < ks[i - 1]![0]);
        const levelDesc = d.some((i) => ks[i]![0] === ks[i - 1]![0] && ks[i]![1] < ks[i - 1]![1]);
        if (mealDesc) out.residualMealDescent++;
        if (levelDesc) out.residualLevelDescent++;
        const bucket = `${short ? 'short' : 'full'}/${mealDesc ? 'meal' : ''}${levelDesc ? 'level' : ''}`;
        out.picksHistogram[bucket] = (out.picksHistogram[bucket] ?? 0) + 1;
        if (samples.length < 10 && !short) samples.push(`seed ${s} ${meal} n=${n} keys=[${ks.map((k) => k.join('/')).join(',')}] desc=[${d.join(',')}] names=${got.map((x) => x.name).slice(0, 8).join('|')}`);
      }
    }
    console.log('ROOT4', JSON.stringify(out));
    console.log('FULLSAMPLES', JSON.stringify(samples, null, 0));
    expect(out.cases).toBe(900);
  }, 300000);
});
