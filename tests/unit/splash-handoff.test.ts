import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('the splash never sits over the page as a second layer of text (main 2026-12-05)', () => {
  it('leaves on a cut, not a fade', () => {
    const splash = src('src/ui/pages/Splash.tsx');
    expect(splash).toContain('exit={{ opacity: 0, transition: { duration: 0 } }}');
    expect(splash).not.toMatch(/exit=\{\{[^}]*duration:\s*0?\.\d/);
  });
  it('is mounted once from the store flag, so in-app navigation cannot bring it back', () => {
    expect(src('src/ui/app/App.tsx')).toContain('!splashSeen && <Splash');
  });
});
