// main 2026-12-08, the standing proof: the SAME fridge, two days, through the real handler (not a unit of the rotation).
// The day lives on the server clock, so the handler is called with an injected now().
// 1) the first five do not move inside one day: opening the app again is not a new day.
// 2) a new day gives a new first five, and a dish of yesterday's five stays ONLY when no dish of equal standing is free
//    («لو فيه بديل بنفس الجودة»). This test must keep passing through any later change.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { buildContext } from '../../functions/_lib/engine';
import { haveSet, servedScore } from '../../functions/_lib/library';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { Context } from '../../src/lib/recipe-engine/validate';

const read = (p: string) => readFileSync(p, 'utf8');
const RAW = JSON.parse(read('public/library/index.json')) as LibraryIndexEntry[];
const TAGS0 = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const T0 = new Map(TAGS0.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));
const idx = new Map(INDEX.map((e) => [e.id, e]));

// the fridge, by catalog id, so the test scores a dish exactly as the handler does
const FRIDGE = [
  { id: 'chicken', name: 'فراخ' },
  { id: 'rice', name: 'رز' },
  { id: 'onion', name: 'بصل' },
  { id: 'tomato', name: 'طماطم' },
  { id: 'potato', name: 'بطاطس' },
  { id: 'carrot', name: 'جزر' },
  { id: 'peas', name: 'بسلة' },
];
const ctx: Context = buildContext(validBody({ ingredients: FRIDGE }) as never);
const have = haveSet(ctx);
const score = (id: string): number => servedScore(idx.get(id)!, ctx.mealType, have);

// one KV for the whole test: the rule reads yesterday's five back from it, exactly as production does
const kv = memKv();
const env = (): Record<string, unknown> => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });

async function serve(at: string) {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const r = await handleGenerate(postGenerate(validBody({ ingredients: FRIDGE })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES, now: () => Date.parse(at) } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string }[] };
  expect(r.status, `the handler answered for ${at}`).toBe(200);
  return j.recipes ?? [];
}

describe('the two-day rule, through the handler', () => {
  it('the first five hold for the day, change on the next day, and yesterday\'s five only stay when nothing equal is free', async () => {
    const day1 = await serve('2026-12-08T14:00:00+02:00');
    const sameDay = await serve('2026-12-08T19:00:00+02:00'); // later the same day: the first five must not move
    const day2 = await serve('2026-12-09T14:00:00+02:00');
    expect(day1.length, 'day 1 served a full page').toBeGreaterThanOrEqual(5);
    const five1 = day1.slice(0, 5).map((r) => r.id);
    const five2 = day2.slice(0, 5).map((r) => r.id);
    expect(sameDay.slice(0, 5).map((r) => r.id), 'the same day keeps the same first five').toEqual(five1);
    expect(five2, 'the next day gives a different first five').not.toEqual(five1);
    const shared = five1.filter((x) => five2.includes(x));
    const stuck = shared.filter((id) => day2.slice(5).some((r) => !five1.includes(r.id) && score(id) - score(r.id) <= 2));
    expect(stuck, `yesterday's dishes that had an equal alternative and still led today: ${stuck.join(', ')}`).toEqual([]);
    console.log('FIVE1', JSON.stringify(day1.slice(0, 5).map((r) => `${r.id} ${r.name}`)));
    console.log('FIVE2', JSON.stringify(day2.slice(0, 5).map((r) => `${r.id} ${r.name}`)));
    console.log('SHARED', JSON.stringify(shared));
  });
});
