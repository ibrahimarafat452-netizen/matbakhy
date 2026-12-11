import { describe, expect, it } from 'vitest';
import { inHead, inTitle } from '../../functions/_lib/scoring';

/** Ibrahim 11 Dec 2026 (via main): a dish name is matched word by word, never by substring. «بالحمص» is not «لحم» and
 *  «بالطحينة» is not «طحين» - the two false positives the substring matcher produced across the 640 names. */
describe('dish names match whole words, not substrings', () => {
  it('«بالحمص» is not «لحم»: a chickpea dish is not built on meat', () => {
    expect(inTitle('فتة بالحمص', 'lamb')).toBe(false);
    expect(inHead('فتة بالحمص', 'lamb')).toBe(false);
    // and the word that really is there still matches: chickpea is «حمص»
    expect(inTitle('فتة بالحمص', 'chickpeas')).toBe(true);
  });

  it('«بالطحينة» is not «طحين»: tahini is not flour', () => {
    expect(inTitle('سمك بالطحينة', 'flour')).toBe(false);
    expect(inHead('باذنجان مشوي بالطحينة', 'flour')).toBe(false);
    expect(inTitle('سمك بالطحينة', 'tahini')).toBe(true);
  });

  it('«عيش بلدي» matches bread as a whole phrase, and a word that only contains it does not', () => {
    // «عيش بلدي» is one of bread's own names, so it still counts - the rule is whole words, not fewer matches
    expect(inTitle('عيش بلدي بالجبنة', 'bread')).toBe(true);
    expect(inHead('عيش بلدي بالجبنة', 'bread')).toBe(true);
    // a longer word that merely contains «عيش» is not bread
    expect(inTitle('معيشة بالخضار', 'bread')).toBe(false);
  });

  it('the article and the ب/و/ك/ف preposition come off the front of a word before comparing', () => {
    expect(inTitle('طماطم بالليمون', 'tomato')).toBe(true);
    expect(inTitle('طماطم والليمون', 'lemon')).toBe(true);
    expect(inHead('سلطة طماطم بالليمون', 'tomato')).toBe(true);
    // «بالليمون» is lemon, not a word that starts with it
    expect(inTitle('طماطم بالليمون', 'lime')).toBe(false);
  });
});
