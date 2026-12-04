import { describe, expect, it } from 'vitest';
import { storyIdFor } from '../../src/ui/components/stories/match';
import { EXTRAS, STORIES, STATIONS } from '../../src/ui/components/stories/stories';

describe('dish story match', () => {
  it('matches the layer-1 dishes after normalising', () => {
    const t: [string, string][] = [['كشري', 'cairo'], ['كشري مصري', 'cairo'], ['طعمية', 'tamiya'], ['فلافل', 'tamiya'], ['فول', 'foul'], ['فول مدمس', 'foul'], ['كبدة إسكندراني', 'alex'], ['نشابي', 'aswan'], ['النشاب', 'aswan'], ['جاكود', 'jakood'], ['بط محشي', 'duck'], ['مشبك', 'damietta'], ['كاساتا', 'portsaid'], ['فطير مشلتت', 'menoufia']];
    for (const [n, id] of t) expect(storyIdFor(n), n).toBe(id);
  });
  it('gives no match for other dishes', () => { for (const n of ['فراخ مع رز', 'كبدة مقلية', 'فطير بالجبنة', 'سلطة']) expect(storyIdFor(n), n).toBeNull(); });
  it('content is complete: every story has lines and sources, extras counts follow the spec', () => {
    expect(STORIES.length).toBe(10);
    for (const s of STORIES) { expect(s.lines.length).toBeGreaterThan(0); expect(s.sources.every((x) => x.url.startsWith('https://'))).toBe(true); }
    expect(STATIONS.length).toBe(6);
    expect(Object.fromEntries(Object.entries(EXTRAS).map(([k, v]) => [k, v.length]))).toEqual({ alex: 2, damietta: 3, aswan: 3, portsaid: 5, menoufia: 1 });
  });
});
