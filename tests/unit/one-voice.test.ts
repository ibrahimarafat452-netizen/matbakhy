import { describe, expect, it } from 'vitest';
import { S } from '../../src/ui/strings/ar';
import { HOME_COPY } from '../../src/ui/components/home/homeCopy';
import { t as SERVER_STRINGS } from '../../src/lib/strings';
import { U as UX2_COPY } from '../../src/ui/components/ux2/copy';
import { dayKey, resetAtSec } from '../../functions/_lib/quota';

// QA 1 + 2 (2026-12-05): one word for closing, one sentence for a spent quota, everywhere.
describe('one voice', () => {
  it('the backdrop and the close button say the same word', () => {
    expect(S.common.closeBackdrop).toBe(S.common.close);
  });
  it('every spent-quota line is the same sentence', () => {
    const canon = 'اقتراحات النهارده خلصت، وبعد نص الليل بترجع من الأول، ومستنيك بكرة بأكلات جديدة.';
    expect(HOME_COPY.dish.quota).toBe(canon);
    expect(S.errors.quota.text).toBe(canon);
    expect(S.errors.quotaText()).toBe(canon);
    expect(SERVER_STRINGS.api.quotaHint).toBe(canon);
    expect(UX2_COPY.results.allowanceGone).toBe(canon);
    expect(HOME_COPY.dish.quota).not.toContain('خلّصت محاولات');
  });
});

// QA 3 (2026-12-05): the counter day is the Cairo calendar day, so «بعد نص الليل» is true. 02:01 EET on 5 Dec 2026
// must reset at 00:00 Cairo on 6 Dec 2026 (the live /api answer carried exactly this resetAt).
describe('the quota day is Cairo', () => {
  const now = Date.UTC(2026, 11, 5, 0, 1); // 02:01 EET, 5 Dec 2026
  it('keys the day on the Cairo date, not UTC', () => {
    expect(dayKey(now)).toBe('20261205');
    expect(dayKey(Date.UTC(2026, 11, 5, 21, 30))).toBe('20261205'); // 23:30 EET still the 5th
    expect(dayKey(Date.UTC(2026, 11, 5, 22, 30))).toBe('20261206'); // 00:30 EET now the 6th
  });
  it('resets at the next Cairo midnight', () => {
    expect(resetAtSec(now)).toBe(Date.UTC(2026, 11, 5, 22, 0) / 1000);
  });
});
