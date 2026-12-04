// Owner decision: per-user daily limit is 5 (adjustable via QUOTA_PER_DAY). Code default and wrangler.toml must agree.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { limits } from '../../functions/_lib/quota';
import type { Env } from '../../functions/_lib/types';

describe('per-user daily limit', () => {
  it('defaults to 5 in code', () => {
    expect(limits({} as unknown as Env).perDay).toBe(5);
  });
  it('wrangler.toml sets 5 (vars override code defaults)', () => {
    expect(readFileSync('wrangler.toml', 'utf8')).toMatch(/^QUOTA_PER_DAY\s*=\s*"5"/m);
  });
  it('is adjustable through the env value', () => {
    expect(limits({ QUOTA_PER_DAY: '3' } as unknown as Env).perDay).toBe(3);
  });
});
