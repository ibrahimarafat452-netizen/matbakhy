// main 2026-12-08 (3:21 PM): when the ready level holds fewer than five dishes, the answer fills from the next level
// («ناقصك حاجة») instead of coming back as a short page. Measured through the real handler on a thin fridge.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import type { LibraryIndexEntry } from '../../src/contract/library';

const read = (p: string) => readFileSync(p, 'utf8');
const RAW = JSON.parse(read('public/library/index.json')) as LibraryIndexEntry[];
const TAGS0 = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const T0 = new Map(TAGS0.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));

async function serve(ingredients: { id: string; name: string }[], mealType = 'dinner') {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const r = await handleGenerate(postGenerate(validBody({ ingredients, mealType })), { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' }, { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string; optionalAdditions?: string[] }[] };
  expect(r.status, 'the handler answered').toBe(200);
  return j.recipes ?? [];
}
const miss = (r: { optionalAdditions?: string[] }) => (r.optionalAdditions ?? []).length;

describe('a thin ready level fills from the next level instead of a short page', () => {
  it('one ingredient: the page still holds at least five cards, ready first then the near misses', async () => {
    const out = await serve([{ id: 'potato', name: 'بطاطس' }]);
    const ready = out.filter((r) => miss(r) === 0).length;
    console.log('CARDS', out.length, 'READY', ready, JSON.stringify(out.map((r) => `${r.id}:${miss(r)}`)));
    expect(out.length, 'a short page is not an answer').toBeGreaterThanOrEqual(5);
    // the ready dishes lead, and the fill comes from the next level
    const firstMiss = out.findIndex((r) => miss(r) > 0);
    if (firstMiss >= 0) expect(out.slice(firstMiss).every((r) => miss(r) > 0), 'ready dishes lead, the fill follows').toBe(true);
    expect(out.length > ready, 'the page is longer than the ready level alone').toBe(true);
  });
});
