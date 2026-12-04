import { describe, expect, it } from 'vitest';
import { dishShareUrl, shareDishLink } from '@/ui/components/ux2/shareDish';
import { isDishLinkId } from '@/ui/pages/dishLinkId';

describe('the dish link one cook sends another', () => {
  it('is the public dish page, tagged as a share', () => {
    expect(dishShareUrl('https://matbakhy.pages.dev', 'eg-001')).toBe('https://matbakhy.pages.dev/d/eg-001?src=share');
  });
  it('encodes the id, so a weird id can never break the path', () => {
    expect(dishShareUrl('https://x.test', 'a/b?c')).toBe('https://x.test/d/a%2Fb%3Fc?src=share');
  });
  it('only real library ids have a page to point at', () => {
    expect(isDishLinkId('eg-001')).toBe(true);
    expect(isDishLinkId('mt-005')).toBe(true);
    for (const bad of ['', 'eg-01', 'eg-0001', 'EG-001', 'mock-koshari', 'eg-001?x', '../eg-001', undefined]) expect(isDishLinkId(bad)).toBe(false);
  });
});

describe('shareDishLink', () => {
  it('uses the native sheet when the phone has one', async () => {
    const seen: { title: string; url: string }[] = [];
    const out = await shareDishLink('eg-001', 'كشري', 'https://x.test', { share: async (d) => { seen.push(d); }, copy: async () => { throw new Error('no'); } });
    expect(out).toBe('shared');
    expect(seen).toEqual([{ title: 'كشري', url: 'https://x.test/d/eg-001?src=share' }]);
  });
  it('falls back to the clipboard on a desktop browser (no sheet)', async () => {
    const copied: string[] = [];
    const out = await shareDishLink('eg-001', 'كشري', 'https://x.test', { copy: async (t) => { copied.push(t); } });
    expect(out).toBe('copied');
    expect(copied).toEqual(['https://x.test/d/eg-001?src=share']);
  });
  it('falls back to the clipboard when the sheet fails for a reason other than cancel', async () => {
    const out = await shareDishLink('eg-001', 'كشري', 'https://x.test', { share: async () => { throw new Error('NotAllowed'); }, copy: async () => {} });
    expect(out).toBe('copied');
  });
  it('a cancelled sheet copies nothing and says nothing', async () => {
    let copied = false;
    const err = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    const out = await shareDishLink('eg-001', 'كشري', 'https://x.test', { share: async () => { throw err; }, copy: async () => { copied = true; } });
    expect(out).toBe('cancelled');
    expect(copied).toBe(false);
  });
  it('reports failure when there is neither a sheet nor a clipboard', async () => {
    expect(await shareDishLink('eg-001', 'كشري', 'https://x.test', {})).toBe('failed');
  });
});
