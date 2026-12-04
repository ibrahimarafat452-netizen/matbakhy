import { describe, expect, it } from 'vitest';
import { appConfig } from '../../src/app/config';
import { t } from '../../src/lib/strings';
describe('app name config', () => {
  it('strings read the name from the single config', () => {
    expect(t.appName).toBe(appConfig.name);
  });
});
