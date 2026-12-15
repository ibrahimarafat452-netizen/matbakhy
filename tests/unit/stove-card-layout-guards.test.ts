import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Ibrahim via main 2026-12-15, on his own phone: four things he circled on the live stove screen. Each one is a rule that
// can quietly disappear in a later CSS pass, so each one is pinned here with the reason it exists.
const stoveCss = readFileSync('src/ui/components/stove/stove-scene.css', 'utf8');
const ux2Css = readFileSync('src/ui/components/ux2/ux2.css', 'utf8');
const stoveTsx = readFileSync('src/ui/pages/Stove.tsx', 'utf8');

const rule = (css: string, selector: string): string => {
  const i = css.indexOf(selector + '{');
  expect(i, `rule ${selector} is gone`).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf('}', i));
};

describe('stove card name: two lines, then dots', () => {
  const nm = rule(stoveCss, '.stove-stage .dish .nm');

  it('clamps the name to two lines with an ellipsis (b3c47d5 took this off and Ibrahim put it back)', () => {
    expect(nm).toContain('-webkit-line-clamp:2');
    expect(nm).toContain('-webkit-box-orient:vertical');
    expect(nm).toContain('overflow:hidden');
    expect(nm).toContain('text-overflow:ellipsis');
    expect(nm).toContain('display:-webkit-box');
  });

  it('keeps the 1px inline padding that stops the glyph edge of «زبدة» being eaten', () => {
    expect(nm).toContain('padding:0 1px');
  });

  it('never lets a line leave the card', () => {
    expect(nm).toContain('overflow-wrap:anywhere');
    expect(nm).toContain('max-width:100%');
  });
});

describe('stove topbar: the chips row', () => {
  const topbar = rule(stoveCss, '.stove-stage .topbar');
  const tag = rule(stoveCss, '.stove-stage .tag');

  it('wraps instead of running past the screen edge (his phone cut «التلاجة» on the left)', () => {
    expect(topbar).toContain('flex-wrap:wrap');
  });

  it('stays out from under the browser bar', () => {
    expect(topbar).toContain('env(safe-area-inset-top');
  });

  it('keeps each chip whole and lets the row shrink it', () => {
    expect(tag).toContain('white-space:nowrap');
    expect(tag).toContain('min-width:0');
    expect(tag).toContain('flex:0 1 auto');
  });

  it('is part of the floor the card row is pushed below, so no card covers it', () => {
    expect(stoveTsx).toContain("stage.querySelector<HTMLElement>('.topbar')");
    expect(stoveTsx).toMatch(/const floor = Math\.max\([\s\S]{0,300}topbar\.getBoundingClientRect\(\)\.bottom/);
  });
});

describe('stove bottom controls', () => {
  const swap = rule(ux2Css, '.stove-stage .swaparrow:not(.back):not(.sundus)');
  const sundus = rule(ux2Css, '.stove-stage .swaparrow.sundus');
  const sundusSpan = rule(ux2Css, '.stove-stage .swaparrow.sundus span');
  const back = rule(ux2Css, '.stove-stage .swaparrow.back');

  it('puts «غيّرها» in the left corner, 12px in, never wider than the screen', () => {
    expect(swap).toContain('left:12px !important');
    expect(swap).toContain('right:auto !important');
    expect(swap).toContain('max-width:calc(100vw - 24px)');
  });

  it('keeps «اللي قبلهم» in the right corner', () => {
    expect(back).toContain('right:12px');
    expect(back).toContain('left:auto !important');
  });

  it('drops the yellow frame from the Sundus sentence, for good', () => {
    expect(sundus).not.toContain('#e8b53c');
    expect(sundus).toContain('background:none');
    expect(sundus).toContain('border:0');
    expect(sundus).toContain('box-shadow:none');
    expect(sundus).toContain('border-radius:0');
  });

  it('keeps the sentence at two lines in the same left corner, clear of «اللي قبلهم»', () => {
    expect(sundus).toContain('left:12px');
    expect(sundus).toContain('max-width:calc(100vw - 150px)');
    expect(sundusSpan).toContain('-webkit-line-clamp:2');
  });

  it('keeps the sentence readable over the stove art with a cream halo, not a frame', () => {
    expect(sundus).toContain('text-shadow:');
    expect(sundus).toContain('color:#2b1a05');
  });
});
