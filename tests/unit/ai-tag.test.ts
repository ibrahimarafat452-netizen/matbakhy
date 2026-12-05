import { describe, expect, it } from 'vitest';
import { aiTagNames, busyCopy } from '../../src/ui/lib/aiTag';

const copy = { thinking: 'سندس بتفكر...', looking: 'بندوّر على أكلات تانية...' };

describe('AI tag is gated on the server dishAI flag (owner ruling 2026-12-05)', () => {
  it('drops every tag when dishAI is off, even if the answer carried names', () => {
    expect(aiTagNames(['كشري بالبصل المحمر'], false)).toEqual([]);
  });
  it('keeps the tag when dishAI is on', () => {
    expect(aiTagNames(['كشري بالبصل المحمر'], true)).toEqual(['كشري بالبصل المحمر']);
  });
  it('never says «سندس بتفكر...» with dishAI off, even on a library-dry answer', () => {
    expect(busyCopy(false, true, copy)).toBe(copy.looking);
    expect(busyCopy(false, false, copy)).toBe(copy.looking);
  });
  it('says «سندس بتفكر...» only when dishAI is on and the answer fell back to the library', () => {
    expect(busyCopy(true, true, copy)).toBe(copy.thinking);
    expect(busyCopy(true, false, copy)).toBe(copy.looking);
  });
});
