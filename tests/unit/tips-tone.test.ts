import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

// One address form in every dish tip (QA 2026-12-03): masculine/neutral imperative, never the feminine «نضفي، جمدي، اخلطي».
const DIR = 'public/library/dish';
const dishes = readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as { id: string; recipe: { tips?: string[] } });
// the feminine forms the converter knows (scripts/tips-masculine.py keeps the single source of the list)
const py = readFileSync('scripts/tips-masculine.py', 'utf8');
const block = (name: string) => (py.match(new RegExp(`${name} = """([\\s\\S]*?)"""`))?.[1] ?? '').split(/\s+/).filter(Boolean);
const mapKeys = [...py.matchAll(/'([^']+)': '[^']+'/g)].map((m) => m[1]!);
const FEM = new Set([...block('STRIP'), ...block('STRIP_SFX'), ...mapKeys]);
const NEUTRAL_OR_NOUN = new Set(['حمصي', 'ملحي', 'بلي', 'قصي', 'سبكي']); // handled by MAP; may be a real noun/other word only if absent from tips
const words = (t: string) => t.match(/[\u0621-\u0652]+/g) ?? [];

describe('dish tips use one masculine/neutral address form', () => {
  it('the feminine word list is real (guards the test itself)', () => { expect(FEM.size).toBeGreaterThan(150); });
  it('no tip contains a feminine imperative or the feminine «انتِ»', () => {
    const bad: string[] = [];
    for (const d of dishes) for (const t of d.recipe.tips ?? []) {
      for (const w of words(t)) if (FEM.has(w) && !NEUTRAL_OR_NOUN.has(w)) bad.push(`${d.id}: ${w}`);
      if (/(^|[^\u0621-\u0652])(انتِ|انتي )/.test(t)) bad.push(`${d.id}: انتِ`);
      if (/واخدة|شداد/.test(t)) bad.push(`${d.id}: feminine adjective`);
    }
    expect(bad).toEqual([]);
  });
  it('«رز بالكركم والفراخ المسحبة»: the turmeric tip is clear (no dangling «يديه»)', () => {
    const d = dishes.find((x) => x.id === 'mt-123')!;
    const tip = (d.recipe.tips ?? []).join(' ');
    expect(tip).toContain('الكركم');
    expect(tip).not.toMatch(/يديه/);
    expect(tip.length).toBeGreaterThanOrEqual(30);
    expect(tip.length).toBeLessThanOrEqual(170);
  });
});
