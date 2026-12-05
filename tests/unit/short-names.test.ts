import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHORT_NAMES, cardTitle } from '../../src/lib/library/shortNames';

const index = JSON.parse(readFileSync(new URL('../../public/library/index.json', import.meta.url), 'utf8')) as Array<{ id: string; name: string }>;
const byId = new Map(index.map((d) => [d.id, d.name]));

describe('hand-written card names (main 2026-12-05)', () => {
  it('only names dishes that exist in the library', () => {
    for (const id of Object.keys(SHORT_NAMES)) expect(byId.has(id)).toBe(true);
  });
  it('every short name is shorter than the real name', () => {
    for (const [id, short] of Object.entries(SHORT_NAMES)) expect(short.length).toBeLessThan((byId.get(id) ?? '').length);
  });
  it('a dish without a short name keeps its own name', () => {
    expect(cardTitle({ id: 'eg-001', name: 'كشري' })).toBe('كشري');
    expect(cardTitle({ id: 'mt-079', name: 'لحمة مفرومة حارة بالطماطم والفلفل على الطريقة المكسيكية' })).toBe('لحمة مفرومة حارة بالطماطم');
  });
});
