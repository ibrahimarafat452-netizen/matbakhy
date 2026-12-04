import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
// Ibrahim 2026-12-04 (via main): the first splash holds 3 seconds. The replayed tree had 1500 ms; production holds 3000.
it('Splash.tsx holds 3000 ms before onDone', () => {
  expect(readFileSync('src/ui/pages/Splash.tsx', 'utf8')).toMatch(/setTimeout\(onDone, 3000\)/);
});
