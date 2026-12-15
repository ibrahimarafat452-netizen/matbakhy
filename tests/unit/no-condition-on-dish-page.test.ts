import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Ibrahim via main 2026-12-06: the healthyCondition note («الملح نص ملعقة», «شيل الجلد») is not shown on the cooking
// screen or the stove screens. 2026-12-08 (via main) he opened it again for the dish page ONLY, and only while the «صحي»
// filter is on (src/ui/pages/RecipeDetail.tsx reads prefs.healthy first) - the cooking screen and the stove stay clean.
describe('healthyCondition is not rendered on a dish page', () => {
  it('neither the cook preview, the stove sheet nor the stove card reads or renders the note', () => {
    const cook = readFileSync('src/ui/pages/Cooking.tsx', 'utf8'), stove = readFileSync('src/ui/pages/Stove.tsx', 'utf8');
    expect(cook).not.toMatch(/useDishCondition\(|data-testid="healthy-condition"|cookCondition/);
    expect(stove).not.toMatch(/sheet-condition|sheetcond|card-condition/);
  });
  // 2026-12-12: 385 conditional dishes after the three foreign dishes left the library.
  // 2026-12-15 (Ibrahim, via main): 27 dishes whose numbers break a sodium/fat/sugar limit moved from «صحي» to
  // «بشروط», so the count is 412. The rule did not change - the verdicts did, by the owner's decision.
  // 2026-12-15 (Ibrahim, via main 7:35 PM): after the reclass 317 dishes carry a written condition (59 came out clean).
  it('the data is still there: the 317 conditional dishes carry their reviewed condition', () => {
    const tags: { healthyCondition?: string }[] = JSON.parse(readFileSync('public/library/tags.json', 'utf8'));
    expect(tags.filter((t) => t.healthyCondition && t.healthyCondition.trim()).length).toBe(317);
  });
});
