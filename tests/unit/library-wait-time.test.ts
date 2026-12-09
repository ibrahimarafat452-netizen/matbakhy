import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { aiRecipeSchema, WAIT_TYPES } from '../../src/contract/schema';
import { activeMinutes, waitTotal, totalWithWait, waitBadge, timeLines } from '../../src/ui/components/ux2/cookTime';

type D = { id: string; recipe: any };
const dishes: D[] = readdirSync('public/library/dish').map((f) => JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8')));
const tags: { id: string; quick: boolean; min?: number }[] = JSON.parse(readFileSync('public/library/tags.json', 'utf8'));

describe('items 6 and 10: time from data', () => {
  it('every dish parses with the new fields', () => {
    expect(dishes.length).toBe(640);
    for (const d of dishes) expect(aiRecipeSchema.safeParse(d.recipe).success, d.id).toBe(true);
  });
  it('displayed total = active + wait, and dish waitMinutes is the sum of its steps', () => {
    for (const d of dishes) {
      const r = d.recipe; const sum = r.steps.reduce((a: number, s: any) => a + (s.waitMinutes ?? 0), 0);
      expect(r.waitMinutes ?? 0, d.id).toBe(sum);
      // buyReady (Ibrahim via main 2026-12-08): the soak stays in the steps but is never time the cook waits
      expect(waitTotal(r), d.id).toBe(r.buyReady ? 0 : sum);
      expect(totalWithWait(r), d.id).toBe(r.prepTimeMinutes + r.cookTimeMinutes + (r.buyReady ? 0 : sum));
      expect(activeMinutes(r), d.id).toBe(r.totalTimeMinutes);
    }
  });
  it('no wait type outside the closed set; waitTypes matches the steps; a step has both fields or neither', () => {
    for (const d of dishes) {
      const r = d.recipe; const seen: string[] = [];
      for (const s of r.steps) {
        expect(!!s.waitMinutes === !!s.waitType, `${d.id} step ${s.order}`).toBe(true);
        if (s.waitType) { expect(WAIT_TYPES as readonly string[], d.id).toContain(s.waitType); if (!seen.includes(s.waitType)) seen.push(s.waitType); }
      }
      expect(r.waitTypes ?? [], d.id).toEqual(seen);
    }
  });
  it('the card badge exists only when the dish has a wait; no screen text carries the old fixed rest', () => {
    for (const d of dishes) {
      expect(!!waitBadge(d.recipe), d.id).toBe(!!d.recipe.waitMinutes && !d.recipe.buyReady);
      if (!d.recipe.waitMinutes) expect(timeLines(d.recipe).join(' ') + waitBadge(d.recipe), d.id).not.toMatch(/راحة/);
    }
  });
  it('«سريعة» never holds a dish whose active + wait is over 35', () => {
    const by = new Map(dishes.map((d) => [d.id, d.recipe]));
    for (const t of tags) if (t.quick) expect(totalWithWait(by.get(t.id)), t.id).toBeLessThanOrEqual(35);
    for (const t of tags) expect(t.min, t.id).toBe(totalWithWait(by.get(t.id)));
  });
  it('the six طعمية and فلافل dishes are bought ready: no wait, no badge, and the soak stays in the steps', () => {
    const want = ['ar-016', 'eg-002', 'eg-096', 'gl-005', 'hm-048', 'eg-593'];
    const by = new Map(dishes.map((d) => [d.id, d.recipe]));
    for (const id of want) {
      const r = by.get(id);
      expect(r.buyReady, id).toBe(true);
      expect(waitTotal(r), id).toBe(0);
      expect(totalWithWait(r), id).toBe(r.totalTimeMinutes);
      expect(waitBadge(r), id).toBe('');
      expect(timeLines(r).join(' '), id).not.toMatch(/نقع/);
    }
    // the soak is still written in the steps of the ones that soak: the cook who makes it from scratch reads it there
    const soak = want.filter((id) => (by.get(id).waitMinutes ?? 0) >= 60);
    expect(soak.length).toBeGreaterThan(0);
    for (const id of soak) expect(by.get(id).steps.some((s: any) => s.waitType === 'نقع'), id).toBe(true);
  });
  it('the eight named dishes', () => {
    const want: Record<string, [number, string | null, number]> = {
      'mt-092': [75, 'تتبيل', 60], 'mt-104': [110, null, 0], 'mt-126': [70, 'تتبيل', 60], 'wd-006': [95, 'تخمير', 60],
      'wd-018': [90, 'تبريد', 60], 'wd-029': [120, null, 0], 'wd-078': [80, 'تبريد', 60], 'af-017': [120, 'تتبيل', 720],
    };
    const by = new Map(dishes.map((d) => [d.id, d.recipe]));
    for (const [id, [a, t, w]] of Object.entries(want)) {
      const r = by.get(id); expect(activeMinutes(r), id).toBe(a); expect(r.waitMinutes ?? 0, id).toBe(w);
      expect(r.waitTypes?.[0] ?? null, id).toBe(t);
    }
  });
});
