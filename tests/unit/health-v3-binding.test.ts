import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import health from '../../src/data/health.json';
import { HEALTHY_UI } from '../../src/lib/library/healthyGate';
import { conditionBadge, conditionsOf, conditionsForIngredient, methodConditions } from '../../src/lib/library/healthConditions';
import { healthVerdict, healthyEnough } from '../../src/lib/library/healthVerdict';
import { loadLibraryIndex } from '../../functions/_lib/library';

// Owner rule 2026-12-08 (Ibrahim, via main): the health verdict of a dish is the dish-by-dish classification v3, bound to
// all 640 dishes, and «صحي» filters on that verdict - never on the old tag numbers. These tests are the proof that the
// data, the served tags file and the runtime all say the same thing.
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as unknown;
const INDEX = read('public/library/index.json') as { id: string; name: string }[];
const TAGS = read('public/library/tags.json') as { id: string; healthy: boolean; healthyCondition?: string }[];
const DISHES = (health as unknown as { dishes: Record<string, { v: string; c?: string[]; t?: string[] }> }).dishes;
const UNHEALTHY = Object.keys(DISHES).find((id) => DISHES[id]!.v === 'unhealthy')!;
const HEALTHY = Object.keys(DISHES).find((id) => DISHES[id]!.v === 'healthy')!;
const CODES = (health as unknown as { codes: Record<string, unknown> }).codes;

describe('the classification v3 is bound to every one of the 637 dishes', () => {
  it('covers the whole index, and the index covers it', () => {
    const ids = INDEX.map((e) => e.id).sort();
    expect(Object.keys(DISHES).sort()).toEqual(ids);
    expect(ids).toHaveLength(637);
  });

  // 2026-12-12: the three foreign dishes left the library, so conditional is 385 (recounted from src/data/health.json).
  // 2026-12-15 (Ibrahim, via main): 27 dishes that break a sodium/fat/sugar limit moved from healthy to conditional, so the
  // split is 154 / 412 / 71. The counts changed by the owner's decision, not by the code.
  it('counts the three verdicts the owner was given: 154 healthy, 412 conditional, 71 unhealthy', () => {
    const c = { healthy: 0, conditional: 0, unhealthy: 0 };
    for (const d of Object.values(DISHES)) c[d.v as keyof typeof c] += 1;
    expect(c).toEqual({ healthy: 154, conditional: 412, unhealthy: 71 });
  });

  it('attaches the condition codes, and every code it uses is one of the 21 reviewed ones', () => {
    expect(Object.keys(CODES)).toHaveLength(21);
    let withCodes = 0;
    for (const [id, d] of Object.entries(DISHES)) {
      for (const code of d.c ?? []) expect(Object.keys(CODES), `${id} ${code}`).toContain(code);
      if ((d.c ?? []).length) {
        withCodes += 1;
        expect((d.t ?? []).length, id).toBe((d.c ?? []).length);
        for (const t of d.t ?? []) expect(t.trim().length, id).toBeGreaterThan(0);
      }
      if (d.v === 'conditional') expect((d.c ?? []).length, id).toBeGreaterThan(0);
    }
    expect(withCodes).toBe(412);
  });

  it('the served tags file carries the same verdict and the same reviewed words', () => {
    const by = new Map(TAGS.map((t) => [t.id, t]));
    expect(TAGS).toHaveLength(637);
    for (const [id, d] of Object.entries(DISHES)) {
      const t = by.get(id)!;
      expect(t.healthy, id).toBe(d.v !== 'unhealthy');
      expect((t.healthyCondition ?? ''), id).toBe((d.t ?? []).join(' | '));
    }
  });

  it('the runtime reads the verdict, not the tag number: a stale flag in tags.json cannot change a verdict', async () => {
    const stale = TAGS.map((t) => (t.id === UNHEALTHY ? { ...t, healthy: true } : t.id === 'mt-100' ? { ...t, healthy: false } : t));
    const env = { ASSETS: { fetch: async (req: Request) => (req.url.endsWith('tags.json') ? new Response(JSON.stringify(stale)) : new Response(JSON.stringify(INDEX))) } };
    const loaded = await loadLibraryIndex(env as never);
    const by = new Map(loaded.map((e) => [e.id, e]));
    expect(healthVerdict(UNHEALTHY)).toBe('unhealthy');
    expect(by.get(UNHEALTHY)?.healthy).toBe(false); // tags.json said true, the review says unhealthy, the review wins
    expect(healthVerdict('mt-100')).toBe('conditional');
    expect(by.get('mt-100')?.healthy).toBe(true); // tags.json said false, «بشروط» is not «مش صحي», it stays
    expect(by.get('mt-100')?.healthyCondition).toBe('المكرونة: ثلاثة أرباع الكمية | اللحمة: ثلاثة أرباع الكمية | اختر لحمة مفرومة قليلة الدهن');
    for (const e of loaded) expect(e.healthy, e.id).toBe(healthyEnough(e.id));
  });
});

describe('«بشروط» is the only word a card carries, and the conditions are the reviewed ones', () => {
  it('the filter is open', () => expect(HEALTHY_UI).toBe(true));
  it('a conditional dish says «بشروط», a healthy one says nothing, an unknown dish says nothing', () => {
    expect(conditionBadge('mt-100')).toBe('بشروط');
    expect(conditionBadge(UNHEALTHY)).toBeNull(); // unhealthy: hidden by the filter, never labelled
    expect(conditionBadge(HEALTHY)).toBeNull();
    expect(conditionBadge('live:not-a-library-dish')).toBeNull();
  });
  it('the dish page can place a quantity condition on its ingredient and a method condition above the steps', () => {
    const mt = conditionsOf('mt-100');
    expect(mt.length).toBe(3);
    const ing = conditionsForIngredient('mt-100', 'مكرونة');
    expect(ing.map((c) => c.text)).toContain('المكرونة: ثلاثة أرباع الكمية');
    const method = methodConditions('mt-100').map((c) => c.text);
    expect(method.length).toBeGreaterThan(0);
  });
});
