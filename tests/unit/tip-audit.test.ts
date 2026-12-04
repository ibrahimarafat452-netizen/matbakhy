import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';

describe('dish tips vs their own steps', () => {
  it('tip-audit finds no unreviewed tip naming a food the dish never uses', () => {
    const out = execFileSync('python3', ['scripts/tip-audit.py'], { encoding: 'utf8' });
    expect(out).toContain('candidates: 0');
  });
});
