import type { Page } from '@playwright/test';

/** The intro's skip control, in one place. The house spelling is «تخطي» (commit c2b72a6), the World button carries
 *  class `skip`, and its aria-label duplicates the visible text, so a bare getByRole('button', { name }) matches more
 *  than one element and throws a strict-mode error. This scopes it and tolerates either spelling. */
export const skipIntro = async (p: Page): Promise<void> => {
  await p.locator('button.skip').first().click({ timeout: 6000 }).catch(async () => {
    await p.getByRole('button', { name: /^تخطّ?ي/ }).first().click({ timeout: 4000 }).catch(() => {});
  });
};
