import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
// Ibrahim via main 2026-12-08 (QA): the splash used to hold a fixed 3000 ms on every load, so «سندس بتجهّز المطبخ» covered
// an app that was already ready for 2-3 s. It left when the page was ready: 200 ms floor, 600 ms cap, out on `load`.
// main 2026-12-16 (chatevent-01M9Y4XRG0000000000000000): Ibrahim reversed that. The splash must hold 3 seconds exactly
// from the moment it appears, so the old floor/cap/load-exit rules are gone and this file now asserts the new one.
const src = readFileSync('src/ui/pages/Splash.tsx', 'utf8');
it('the splash holds a fixed three seconds', () => {
  expect(src).toMatch(/setTimeout\(onDone, 3000\)/);
});
it('the old floor/cap/load-exit rules are gone', () => {
  expect(src).not.toMatch(/setTimeout\(finish, 200\)/);
  expect(src).not.toMatch(/setTimeout\(finish, 600\)/);
  expect(src).not.toMatch(/addEventListener\('load', ready/);
});
