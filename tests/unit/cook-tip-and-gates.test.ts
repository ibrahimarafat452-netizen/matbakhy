import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { onRequestGet as health } from '../../functions/api/health';
import type { Env } from '../../functions/_lib/types';
import { dishAiFromHealth } from '@/lib/api/flags';
import { ownTip } from '@/ui/components/ux2/dishTip';

const src = (p: string) => readFileSync(p, 'utf8');
const healthBody = async (env: Partial<Env>) => (await (await health({ env: env as Env })).json()) as Record<string, unknown>;

describe('one server gate for the dish-by-name AI, read at runtime', () => {
  it('health reports dishAI true only when DISH_AI_ENABLED is exactly "1"', async () => {
    expect((await healthBody({ DISH_AI_ENABLED: '1' })).dishAI).toBe(true);
    for (const v of [undefined, '0', 'true', 'yes', '']) expect((await healthBody({ DISH_AI_ENABLED: v })).dishAI).toBe(false);
  });

  it('health leaks no env value, only the boolean', async () => {
    const body = await healthBody({ DISH_AI_ENABLED: '1', GEMINI_API_KEY: 'sk-should-never-appear' });
    expect(JSON.stringify(body)).not.toContain('sk-should-never-appear');
    expect(Object.keys(body).sort()).toEqual(['dishAI', 'env', 'libraryOnly', 'mock', 'ok', 'providers']);
  });

  it('the client parse is off for anything but an explicit true', () => {
    expect(dishAiFromHealth({ dishAI: true })).toBe(true);
    for (const v of [{ dishAI: false }, { dishAI: '1' }, { dishAI: 1 }, {}, null, undefined, '<html>', []]) expect(dishAiFromHealth(v)).toBe(false);
  });

  it('the button is gated by the runtime hook, and no build flag can turn it on', () => {
    const dishSearch = src('src/ui/components/home/DishSearch.tsx');
    expect(dishSearch).toContain('useDishAi()');
    expect(dishSearch).toContain('{aiOn &&');
    expect(dishSearch).not.toContain('VITE_DISH_AI');
    expect(src('src/lib/library/dishSearchFlag.ts')).not.toContain('VITE_DISH_AI');
    expect(src('scripts/release-production.sh')).not.toContain('VITE_DISH_AI');
    expect(src('scripts/deploy-staging.sh')).not.toContain('VITE_DISH_AI');
  });
});

describe('cook screen tip card', () => {
  it('uses the dish\'s own tip, never the general fallback', () => {
    expect(ownTip({ tips: ['سيب الخليط يرتاح'] })).toBe('سيب الخليط يرتاح');
    expect(ownTip({ tips: ['   '] })).toBe('');
    expect(ownTip({ tips: [] })).toBe('');
  });

  it('the card renders only when the dish has a tip, and sits on the preview under the servings row', () => {
    const cooking = src('src/ui/pages/Cooking.tsx');
    expect(cooking).toContain("ownTip(recipe) !== '' &&");
    expect(cooking).toContain('data-testid="cook-tip"');
    expect(cooking).toContain('rounded-card bg-golden-100');
    // owner 2026-12-04: the preview no longer carries the ingredient list, so the card follows the servings control
    expect(cooking.indexOf('cook-tip')).toBeGreaterThan(cooking.indexOf('setServPick(Math.max(1, shownServings - 1))'));
    expect(cooking).toContain('data-testid="preview-ing-pill"'); // ingredients restored behind a collapsed pill
  });
});

describe('service worker update flow', () => {
  it('never auto-activates and re-checks on tab focus', () => {
    const pwa = src('src/lib/pwa/index.ts');
    expect(pwa).toContain('visibilitychange');
    expect(pwa).toContain('reg.update()');
    expect(pwa).not.toContain('skipWaiting()');
    expect(src('scripts/build-sw.mjs')).toContain('No automatic skipWaiting');
  });
});
