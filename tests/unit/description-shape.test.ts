import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Owner decision 12:45 AM (2026-12-05): every dish description is one real sentence (two allowed since his 2026-12-05 corrections) about the dish, never the build
// template «الاسم، طبق كذا». The rewrite runs in batches; tests/fixtures/description-todo.json lists the dishes still
// carrying the template and shrinks with each batch. When it is empty the gate is absolute.
const DIR = 'public/library/dish';
const TEMPLATE = /،\s*طبق\s/;
const todo = new Set(JSON.parse(readFileSync('tests/fixtures/description-todo.json', 'utf-8')) as string[]);
const dishes = readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => {
  const d = JSON.parse(readFileSync(join(DIR, f), 'utf-8')) as { id: string; name: string; recipe?: { description?: string } };
  return { id: d.id, name: d.name, description: (d.recipe?.description ?? '').trim() };
});

describe('dish descriptions', () => {
  it('never fall back to the «الاسم، طبق كذا» template', () => {
    const bad = dishes.filter((d) => TEMPLATE.test(d.description) && !todo.has(d.id)).map((d) => d.id);
    expect(bad).toEqual([]);
  });
  it('are one sentence, not a stub, and not just the dish name', () => {
    const bad = dishes.filter((d) => !todo.has(d.id)).filter((d) => {
      const s = d.description;
      return s.length < 25 || s.length > 200 || s === d.name || !/[.۔]$/.test(s) || s.split(/[.!؟]\s+/).length > 2; // up to two sentences (Ibrahim's correction batches, via main 2026-12-05)
    }).map((d) => d.id);
    expect(bad).toEqual([]);
  });
  it('the remaining list holds only dishes that still exist', () => {
    const ids = new Set(dishes.map((d) => d.id));
    expect([...todo].filter((id) => !ids.has(id))).toEqual([]);
  });
});
