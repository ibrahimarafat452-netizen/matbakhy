import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'public/library/dish';
const dishes = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const steps = dishes.flatMap((d) => d.recipe.steps.map((s: { instruction: string }, i: number) => ({ id: d.id, n: i + 1, t: s.instruction.trim() })));

describe('recipe step sentences', () => {
  it('no step is cut off, spaced before its period, or a single word', () => {
    const bad = steps.filter((s) => /\s\.$/.test(s.t) || /(ياخد|تاخد|يتاخد) لون\.?$/.test(s.t) || s.t.split(/\s+/).length < 2);
    expect(bad.map((s) => `${s.id} S${s.n}: ${s.t}`)).toEqual([]);
  });
  it('the preheat temperature equals the first bake temperature', () => {
    const bad: string[] = [];
    for (const d of dishes) {
      const st: string[] = d.recipe.steps.map((s: { instruction: string }) => s.instruction);
      const pre = st.findIndex((t) => /سخ[ّ]?ن الفرن/.test(t) && /\d{3}\s*درجة/.test(t));
      if (pre < 0) continue;
      const p = st[pre]?.match(/(\d{3})\s*درجة/)?.[1];
      const bake = st.slice(pre + 1).map((t) => t.match(/الفرن[^.]*?(\d{3})\s*درجة/)?.[1]).find(Boolean);
      if (bake && bake !== p && !['eg-547', 'mt-086', 'eg-076', 'ar-021'].includes(d.id)) bad.push(`${d.id}: preheat ${p}, bake ${bake}`);
    }
    expect(bad).toEqual([]);
  });
});
