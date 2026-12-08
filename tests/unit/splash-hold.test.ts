import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
// Ibrahim via main 2026-12-08 (QA): the splash used to hold a fixed 3000 ms on every load, so «سندس بتجهّز المطبخ» covered
// an app that was already ready for 2-3 s. It now leaves when the page is ready: 200 ms floor, 600 ms cap, out on `load`.
// It still shows on every open (owner 2026-12-05) and still stores nothing.
const src = readFileSync('src/ui/pages/Splash.tsx', 'utf8');
it('the splash no longer holds a fixed three seconds', () => {
  expect(src).not.toMatch(/setTimeout\(onDone, 3000\)/);
});
it('it leaves as soon as the page is ready, with a short floor and a hard cap', () => {
  expect(src).toMatch(/setTimeout\(finish, 200\)/);
  expect(src).toMatch(/setTimeout\(finish, 600\)/);
  expect(src).toMatch(/addEventListener\('load', ready/);
  expect(src).toMatch(/document\.readyState === 'complete'/);
});
