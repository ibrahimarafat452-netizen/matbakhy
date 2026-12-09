import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { CATALOG } from '../../src/lib/ingredients/taxonomy';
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
const CORE = new Map(INDEX.map((e) => [e.id, e.coreIds ?? []]));
const IDS = new Set(INDEX.map((e) => e.id));
const PANTRY = new Set(CATALOG.filter((i) => i.role === 'pantry').map((i) => i.id));
const POOL = CATALOG.filter((i) => i.role !== 'pantry').map((i) => ({ id: i.id, name: i.nameAr }));
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const env = (kv: KV): Record<string, unknown> => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });
let deviceSeq = 0;

describe('one seed in detail', () => {
  it('prints the served list with its real level', async () => {
    for (const [s, meal] of [[4, 'dinner'], [3, 'breakfast'], [12, 'breakfast'], [2, 'breakfast'], [10, 'breakfast'], [5, 'lunch']] as [number, string][]) {
      const rand = rng(s);
      const n = 1 + Math.floor(rand() * 12);
      const picks: { id: string; name: string }[] = [];
      const used = new Set<string>();
      while (picks.length < n) { const c = POOL[Math.floor(rand() * POOL.length)]!; if (!used.has(c.id)) { used.add(c.id); picks.push(c); } }
      const have = new Set<string>([...picks.map((x) => x.id), ...PANTRY]);
      const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
      resetAllGateMemory();
      const r = await handleGenerate(postGenerate(validBody({ ingredients: picks, mealType: meal }), { cookie: `loqma_did=one-${++deviceSeq}` }), env(memKv()), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES, now: () => Date.parse('2026-12-08T14:00:00+02:00') } as never);
      const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string; matchStatus?: string; optionalAdditions?: string[] }[] };
      const rows = (j.recipes ?? []).map((x, i) => `${i}:${x.id}${IDS.has(x.id) ? '' : '(NOT-IN-INDEX)'}:lvl${(CORE.get(x.id) ?? []).filter((id) => !have.has(id)).length}:${x.matchStatus ?? '-'}:${(x.optionalAdditions ?? []).length}`);
      console.log(`CASE seed${s} ${meal} n=${n} picks=${picks.map((x) => x.name).join('+')} :: ${rows.join(' | ')}`);
    }
    expect(true).toBe(true);
  }, 120000);
});
