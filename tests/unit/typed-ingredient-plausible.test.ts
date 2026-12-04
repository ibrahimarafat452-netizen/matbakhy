import { it, expect } from 'vitest';
import { plausibleFood } from '@/ui/components/ux2/customStore';
it('gib', () => {
  expect(plausibleFood('زززقق').ok).toBe(false);
  expect(plausibleFood('سمبوسه').ok).toBe(true);
  expect(plausibleFood('كبسه').ok).toBe(true);
  expect(plausibleFood('بطاطا').ok || !!plausibleFood('بطاطا').suggestion).toBe(true);
});
