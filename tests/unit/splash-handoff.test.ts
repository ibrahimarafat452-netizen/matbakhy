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
    const app = src('src/ui/app/App.tsx');
    // one flag, one mount; and the guard is the address the tab opened on - never the live route, which is what used to
    // put the splash back on top of the 404 card after the /cook/ miss redirect (main 2026-12-05)
    expect(app).toContain("!splashSeen && !ENTRY_UNKNOWN && !ENTRY_PATH.startsWith('/cook/') && <Splash");
    expect(app).not.toMatch(/!splashSeen && !loc\.pathname/);
  });
});
