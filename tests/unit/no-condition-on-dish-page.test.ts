import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Ibrahim via main 2026-12-06: the healthyCondition note («الملح نص ملعقة», «شيل الجلد») is not shown on any dish page.
// The data field stays (217 dishes) and the healthy tags are untouched.
describe('healthyCondition is not rendered on a dish page', () => {
  it('neither the cook preview, the stove sheet nor the stove card reads or renders the note', () => {
    const cook = readFileSync('src/ui/pages/Cooking.tsx', 'utf8'), stove = readFileSync('src/ui/pages/Stove.tsx', 'utf8');
    expect(cook).not.toMatch(/useDishCondition\(|data-testid="healthy-condition"|cookCondition/);
    expect(stove).not.toMatch(/sheet-condition|sheetcond|card-condition/);
  });
  it('the data is still there: 217 dishes carry a condition', () => {
    const tags: { healthyCondition?: string }[] = JSON.parse(readFileSync('public/library/tags.json', 'utf8'));
    expect(tags.filter((t) => t.healthyCondition && t.healthyCondition.trim()).length).toBe(217);
  });
});
