// Owner decision (2026-12-04, via main): per-user daily limit is 3, set by QUOTA_PER_DAY in wrangler.toml (production).
// The code fallback stays 5 for local/dev runs, and the env value always wins.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { limits } from '../../functions/_lib/quota';
import type { Env } from '../../functions/_lib/types';

describe('per-user daily limit', () => {
  it('falls back to 5 in code when the env value is absent (dev)', () => {
    expect(limits({} as unknown as Env).perDay).toBe(5);
  });
  it('wrangler.toml sets 3 (vars override code defaults)', () => {
    expect(readFileSync('wrangler.toml', 'utf8')).toMatch(/^QUOTA_PER_DAY\s*=\s*"3"/m);
  });
  it('is adjustable through the env value', () => {
    expect(limits({ QUOTA_PER_DAY: '5' } as unknown as Env).perDay).toBe(5);
  });
});
