import { describe, expect, it } from 'vitest';
import { appConfig } from '../../src/app/config';
import { t } from '../../src/lib/strings';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero (50 minutes showed as 0). Only the digit form changed here; every rule these
// cases measure - the words, the plurals, the counts - is unchanged.
describe('app name config', () => {
  it('strings read the name from the single config', () => {
    expect(t.appName).toBe(appConfig.name);
  });
});
