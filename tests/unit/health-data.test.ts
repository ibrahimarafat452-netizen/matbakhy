// main 2026-12-08 (Ibrahim, via main): the health classification ships as repo data (src/data/health.json, built by
// scripts/build-health-data.py from the reviewed workbook). This file re-checks the generated data on its own, so a bad
// regeneration fails here instead of showing a wrong «بشروط» or a condition nobody reviewed.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LibraryIndexEntry } from '../../src/contract/library';

type Verdict = 'healthy' | 'conditional' | 'unhealthy';
const health = JSON.parse(readFileSync('src/data/health.json', 'utf8')) as {
  source: string;
  counts: Record<Verdict, number>;
  codes: Record<string, { place: 'qty' | 'method' | 'other'; example: string; meaning: string }>;
  dishes: Record<string, { v: Verdict; c?: string[]; t?: string[] }>;
};
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];

describe('the health classification the app ships', () => {
  it('covers every dish in the library with one of the three verdicts', () => {
    expect(index.length).toBe(640);
    expect(Object.keys(health.dishes).length).toBe(index.length);
    for (const e of index) expect(['healthy', 'conditional', 'unhealthy'], `${e.id} has no verdict`).toContain(health.dishes[e.id]?.v);
  });

  it('is 181 healthy / 388 conditional / 71 unhealthy, counted from the data itself', () => {
    const counted: Record<Verdict, number> = { healthy: 0, conditional: 0, unhealthy: 0 };
    for (const d of Object.values(health.dishes)) counted[d.v]++;
    expect(counted).toEqual({ healthy: 181, conditional: 388, unhealthy: 71 });
    expect(health.counts).toEqual(counted);
  });

  it('never uses a code outside the 21-code dictionary, and never more than three conditions', () => {
    expect(Object.keys(health.codes).length).toBe(21);
    for (const [id, d] of Object.entries(health.dishes)) {
      const codes = d.c ?? [];
      expect(codes.length, `${id} carries ${codes.length} conditions`).toBeLessThanOrEqual(3);
      expect(d.t?.length ?? 0, `${id}: texts and codes must line up one for one`).toBe(codes.length);
      for (const code of codes) expect(health.codes[code], `${id}: code ${code} is not in the dictionary`).toBeDefined();
    }
  });

  it('gives every condition a real sentence, and every «بشروط» dish at least one condition', () => {
    for (const [id, d] of Object.entries(health.dishes)) {
      for (const t of d.t ?? []) expect(t.trim().length, `${id} has an empty condition`).toBeGreaterThan(3);
      if (d.v === 'conditional') expect((d.c ?? []).length, `${id} is «بشروط» with no condition`).toBeGreaterThan(0);
      if (d.v === 'healthy') expect((d.c ?? []).length, `${id} is healthy but carries a condition`).toBe(0);
    }
  });

  it('knows where each code is shown: quantity next to the ingredient, method above the steps', () => {
    const places = Object.values(health.codes).map((c) => c.place);
    expect(places.filter((p) => p === 'qty').length).toBe(13);
    expect(places.filter((p) => p === 'method').length).toBe(8);
    expect(places.filter((p) => p === 'other').length).toBe(0);
  });
});
