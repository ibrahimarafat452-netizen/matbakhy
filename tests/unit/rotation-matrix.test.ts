import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import { recordShown, rotationStep, resetRotation, resetShown, shownForRequest } from '../../src/ui/hooks/rotation';

/** The rotation matrix Ibrahim asked for (11 Dec 2026, via main): the same fridge, day by day, with the device counter.
 *  Every row is the first three dishes the server actually serves for that counter. Since the per-dish freshness change
 *  (main, 11 Dec) the device also sends what it showed on the previous step, so this drives both the counter and that map -
 *  exactly what the app does after a full page renders. */
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as unknown;
const RAW = read('public/library/index.json') as { id: string; name: string; coreIds: string[]; allIds?: string[]; mealTypes?: string[] }[];
const TAGS = read('public/library/tags.json') as { id: string; pg?: number; min?: number; healthy?: boolean }[];
const T0 = new Map(TAGS.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min, healthy: T0.get(e.id)?.healthy }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8'))]));
const env = () => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });

const MEAL = 'lunch';
const PICKS = ['فراخ', 'رز', 'بصل'];

async function serve(step: number | undefined, shown: { id: string; step: number; count: number }[] = []): Promise<string[]> {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const body = { ...validBody({ ingredients: PICKS.map((name) => ({ name })), count: 3 }), mealType: MEAL, ...(step !== undefined ? { rotationStep: step } : {}), ...(shown.length ? { shownRecently: shown } : {}) };
  const r = await handleGenerate(postGenerate(body as never), env() as never, { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string }[] };
  const out = (j.recipes ?? []).slice(0, 3);
  // what the app does after a full page reached the screen
  if (step !== undefined) recordShown(step, out.map((x) => x.id));
  return out.map((x) => x.name);
}

describe('rotation matrix: one fridge, day by day', () => {
  it('the counter and the served page per day', async () => {
    store.clear();
    resetRotation();
    const rows: string[] = [];
    const push = async (label: string, step: number) => { const page = await serve(step, shownForRequest(step)); rows.push(`${label} | step=${step} | ${page.join(' / ')}`); return page.join('|'); };

    const d1 = await push('day 1 (first generate)', rotationStep(MEAL, new Date('2026-12-11T09:00:00+02:00')));
    const d1b = await push('day 1 (second generate)', rotationStep(MEAL, new Date('2026-12-11T20:00:00+02:00')));
    // day 2: the app is never opened, so rotationStep is never called (calling it IS the use). Read the stored row instead.
    const stored = JSON.parse(store.get('matbakhy:rotation:v1') ?? '{}') as Record<string, { step: number; day: string }>;
    const d2 = stored[MEAL]!.step;
    const d3 = await push('day 3 (first generate)', rotationStep(MEAL, new Date('2026-12-13T09:00:00+02:00')));
    const d3b = await push('day 3 (second generate)', rotationStep(MEAL, new Date('2026-12-13T21:00:00+02:00')));
    resetRotation();
    resetShown();
    const cleared = await push('localStorage cleared', rotationStep(MEAL, new Date('2026-12-14T09:00:00+02:00')));

    console.log('\n' + rows.join('\n') + `\n(day 2 was never used: step would have been ${d2})\n`);
    expect(d1b).toBe(d1);       // same day, same page
    expect(d3).not.toBe(d1);    // the next day the cook uses it, the page moves
    expect(d3b).toBe(d3);       // and stays put for the rest of that day
    expect(cleared).toBe(d1);   // a cleared device starts from the first page again
    expect(d2).toBe(0);         // skipping a day does not move the counter on its own
  }, 60000);
});

