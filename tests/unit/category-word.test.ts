import { describe, expect, it } from 'vitest';
import { addCustom } from '../../src/ui/components/ux2/customStore';

/** Ibrahim via main 2026-12-07: «خضار» was turned into «خيار» by the typo matcher and added silently. A shelf word is
 *  never added: the fridge asks «تقصد إيه؟» and offers the shelf's own ingredients. */
describe('a shelf word is never added silently', () => {
  it('«خضار» asks instead of becoming «خيار»', () => {
    const r = addCustom('خضار');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe('unclear');
    if (r.reason !== 'unclear') return;
    expect(r.options.length).toBeGreaterThan(1);
    expect(r.options).toContain('بصل');
  });
  it('the other shelves ask too', () => {
    for (const w of ['خضروات', 'لحوم', 'أجبان']) {
      const r = addCustom(w);
      expect(r.ok, w).toBe(false);
      if (!r.ok) expect(r.reason, w).toBe('unclear');
    }
  });
  it('fruit is never added silently either: it asks with names, or refuses as unclear', () => {
    // the catalog has no fruit entries to offer, so the shelf refuses rather than inventing one - both outcomes are the rule
    const r = addCustom('فاكهة');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(['unclear', 'unknown']).toContain(r.reason);
  });
  it('a real ingredient still goes straight in', () => {
    const r = addCustom('خيار');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ing.id).toBe('cucumber');
  });
  it('a typo of a real ingredient is still resolved (the feature that must not break)', () => {
    const r = addCustom('بطاطا');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ing.id).toBe('potato');
  });
});
