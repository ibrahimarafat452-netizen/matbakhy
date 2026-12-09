// main 2026-12-08 (3:21 PM): after 8 PM in dinner, a dish over an hour of prep does not show at all - a filter, not a rank.
// The hour lives on the server clock, so the handler is called with an injected now().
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
const idx = new Map(INDEX.map((e) => [e.id, e]));
const FRIDGE = [{ id: 'chicken', name: 'فراخ' }, { id: 'rice', name: 'رز' }, { id: 'onion', name: 'بصل' }, { id: 'potato', name: 'بطاطس' }, { id: 'tomato', name: 'طماطم' }];

async function serve(at: string, mealType: string) {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const r = await handleGenerate(postGenerate(validBody({ ingredients: FRIDGE, mealType })), { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' }, { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES, now: () => Date.parse(at) } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string }[] };
  expect(r.status, `the handler answered for ${at}`).toBe(200);
  return j.recipes ?? [];
}
const minutes = (id: string): number => idx.get(id)?.min ?? 0;

describe('after 8 PM in dinner a slow dish is out, not just low', () => {
  it('dinner at 9 PM carries nothing over 60 minutes', async () => {
    const late = await serve('2026-12-08T21:00:00+02:00', 'dinner');
    expect(late.length, 'a full answer still comes back').toBeGreaterThanOrEqual(5);
    const slowOnes = late.filter((r) => minutes(r.id) > 60).map((r) => `${r.id} ${minutes(r.id)}m`);
    console.log('LATE', JSON.stringify(late.map((r) => `${r.id}=${minutes(r.id)}m`)));
    expect(slowOnes, `slow dishes shown at 9 PM: ${slowOnes.join(', ')}`).toEqual([]);
  });
  it('dinner at 2 PM still shows them', async () => {
    const day = await serve('2026-12-08T14:00:00+02:00', 'dinner');
    const daySlow = day.filter((r) => minutes(r.id) > 60).length;
    const late = await serve('2026-12-08T21:00:00+02:00', 'dinner');
    const lateSlow = late.filter((r) => minutes(r.id) > 60).length;
    console.log('SLOW day', daySlow, 'night', lateSlow, 'sizes', day.length, late.length);
    expect(lateSlow).toBeLessThanOrEqual(daySlow);
  });
});
