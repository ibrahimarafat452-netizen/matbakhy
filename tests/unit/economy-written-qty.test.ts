import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
type Tag = { id: string; economy: boolean; economyReason: string; nonEssG?: Record<string, number>; essG?: Record<string, number> };
const tags: Tag[] = JSON.parse(readFileSync('public/library/tags.json', 'utf8'));
const by = new Map(tags.map((t) => [t.id, t]));
// Ibrahim 2026-12-06 item 7: a line with no number is read by its words, and only a line that could be expensive can fail the dish closed.
describe('economy tags read written quantities', () => {
  const nowEconomy = ['af-003','af-007','ar-001','ar-004','ar-012','ar-013','ar-024','ar-033','eg-001','eg-004','eg-006','eg-007','eg-014','eg-015','eg-022','eg-046','eg-090','eg-096','eg-102','eg-103','eg-107','eg-111','eg-112','eg-574','eg-575','lt-011','wd-022','wd-049'];
  it.each(nowEconomy)('%s is judged on its real content: economy', (id) => expect(by.get(id)!.economy).toBe(true));
  it('the dishes with a nut / romi / mozzarella line without a number stay out, for that reason', () => {
    for (const id of ['eg-078', 'eg-100', 'eg-099', 'wd-060']) { expect(by.get(id)!.economy).toBe(false); expect(Object.keys(by.get(id)!.nonEssG ?? {}).length).toBeGreaterThan(0); }
  });
  it('only dishes with a possibly expensive unreadable line still fail closed', () => {
    expect(tags.filter((t) => t.economyReason.includes('fails closed')).map((t) => t.id).sort()).toEqual(['eg-072', 'wd-033']);
  });
  it('a dish over the protein limit is never rescued by a written quantity', () => {
    expect(by.get('af-001')!.economy).toBe(false);
  });
});
