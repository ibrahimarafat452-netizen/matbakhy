import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('a release leaves a stamp anyone can curl (main 2026-12-05)', () => {
  it('the release writes dist/version.json with the commit it deployed', () => {
    const sh = src('scripts/release-production.sh');
    expect(sh).toContain('dist/version.json');
    expect(sh).toContain('"commit"');
  });
  it('the worker, the shell and the stamp are never served from a stale cache', () => {
    const headers = src('public/_headers');
    for (const p of ['/', '/index.html', '/sw.js', '/version.json']) expect(headers).toContain(`${p}\n  Cache-Control: no-cache`);
  });
  it('fingerprinted assets keep their long cache', () => {
    expect(src('public/_headers')).toContain('/assets/*\n  Cache-Control: public, max-age=31536000, immutable');
  });
});
