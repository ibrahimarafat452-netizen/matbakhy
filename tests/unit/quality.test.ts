import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { compactQualityCodes } from '../../functions/_lib/quality';
const ok = { name: 'شكشوكة بالبيض والطماطم', dishType: 'eggs', description: 'شكشوكة سريعة بالطماطم والبيض', totalTimeMinutes: 20, tips: ['ممكن تضيف شطة لو بتحب الحراقة'], steps: [{ order: 1, instruction: 'سخّن الزيت في الطاسة', durationMinutes: 2 }, { order: 2, instruction: 'ضيف الطماطم وسيبها تستوي', durationMinutes: 10 }, { order: 3, instruction: 'اكسر البيض وسيبه يتسوي', durationMinutes: 6 }] } as never;
const c = (o: object) => compactQualityCodes({ ...(ok as object), ...o } as never);
describe('compact quality screen', () => {
  it('passes a good recipe', () => expect(c({})).toEqual([]));
  it('null duration', () => expect(c({ steps: [{ order: 1, instruction: 'سخّن الزيت في الطاسة', durationMinutes: null }] })).toContain('STEP_DURATION_MISSING'));
  it('missing duration', () => expect(c({ steps: [{ order: 1, instruction: 'سخّن الزيت في الطاسة' }] })).toContain('STEP_DURATION_MISSING'));
  it('durations far from total', () => { expect(c({ totalTimeMinutes: 60 })).toContain('STEP_DURATION_VS_TOTAL'); expect(c({ totalTimeMinutes: 5 })).toContain('STEP_DURATION_VS_TOTAL'); });
  it('dangling name', () => { expect(c({ name: 'شكشوكة بال' })).toContain('NAME_BROKEN'); expect(c({ name: 'بال بصل' })).toContain('NAME_BROKEN'); });
  it('generic type for a known type', () => expect(c({ dishType: 'generic' })).toContain('DISHTYPE_GENERIC'));
  it('generic ok for unknown dish', () => expect(c({ dishType: 'generic', name: 'طبق الخضار المشكل' })).not.toContain('DISHTYPE_GENERIC'));
  it('broken step / tip', () => { expect(c({ tips: ['ضيف مع'] })).toContain('TIP_BROKEN'); expect(c({ steps: [{ order: 1, instruction: 'قلّب قلّب', durationMinutes: 18 }] , totalTimeMinutes: 18 })).toContain('STEP_BROKEN'); });
  it('latin text', () => expect(c({ tips: ['ممكن تستخدم pan كبيرة'] })).toContain('TIP_BROKEN'));
  it('feminine wording', () => expect(c({ tips: ['سيبي الأكل يرتاح شوية بعد الطبخ'] })).toContain('FEMININE_WORDING'));
});
describe('screen on committed compact/normal fixtures', () => {
  // self-contained: the samples live in tests/fixtures/quality-ab (they were /downloads/ab on one machine, so this test used to skip)
  const dir = 'tests/fixtures/quality-ab';
  const codes = (f: string) => compactQualityCodes(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8').split('\n\n').slice(1).join('\n\n')));
  it('screen flags some compact v1 samples and fewer normal ones', () => {
    const files = readdirSync(dir).filter((f) => f.endsWith('.txt'));
    const compact = files.filter((f) => f.endsWith('compact.txt')), normal = files.filter((f) => f.endsWith('normal.txt'));
    expect(compact.length).toBeGreaterThan(0); expect(normal.length).toBeGreaterThan(0);
    const fc = compact.filter((f) => codes(f).length > 0).length, fn = normal.filter((f) => codes(f).length > 0).length;
    expect(fc).toBeGreaterThanOrEqual(3);
    expect(fn).toBe(0);
    expect(fc).toBeGreaterThan(fn);
    expect(codes('c1-compact.txt')).toContain('NAME_BROKEN');
    expect(codes('c2-compact.txt')).toEqual(expect.arrayContaining(['STEP_DURATION_MISSING', 'DISHTYPE_GENERIC', 'TIP_BROKEN']));
    expect(codes('c3-compact.txt')).toContain('FEMININE_WORDING');
    expect(codes('c4-compact.txt')).toEqual([]);
  });
});
import { contentMismatchCodes } from '../../functions/_lib/quality';
const ing = (...n: string[]) => n.map((name) => ({ name })) as never;
const m = (name: string, ...n: string[]) => contentMismatchCodes({ name, ingredients: ing(...n) });
describe('content mismatch screen', () => {
  it('lentil fatteh without bread/rice -> mismatch', () => expect(m('فتة عدس بالبصل المحمر', 'عدس', 'بصل', 'زيت', 'كمون')).toContain('NAME_STRUCTURE_MISMATCH'));
  it('fatteh with bread ok', () => expect(m('فتة عدس', 'عدس', 'عيش', 'بصل')).toEqual([]));
  it('white sauce without roux -> mismatch', () => { expect(m('مكرونة بالوايت صوص والجبنة', 'مكرونة', 'لبن', 'جبنة')).toContain('NAME_STRUCTURE_MISMATCH'); expect(m('مكرونة بالوايت صوص والجبنة', 'مكرونة', 'لبن', 'جبنة', 'دقيق', 'زبدة')).toEqual([]); });
  it('duplicate ingredient (lemon twice)', () => expect(m('سمك مشوي بالليمون', 'سمك', 'ليمون', 'ليمون', 'ثوم')).toContain('DUPLICATE_INGREDIENT'));
  it('name promises cheese the list lacks', () => expect(m('عجة بطاطس بالجبنة', 'بيض', 'بطاطس')).toContain('NAME_INGREDIENT_MISSING'));
  it('name ok', () => expect(m('عجة بطاطس بالجبنة', 'بيض', 'بطاطس', 'جبنة رومي')).toEqual([]));
});
describe('content screen on local samples', () => {
  const dirs = ['/downloads/ab', '/downloads/lite-gemini-3.1-flash-lite', '/downloads/lite-gemini-3.5-flash-lite'].filter(existsSync);
  it('prints flags', () => { for (const d of dirs) console.log('CONTENT', d, readdirSync(d).map((f) => f.slice(0, 10) + ':' + contentMismatchCodes(JSON.parse(readFileSync(`${d}/${f}`, 'utf8').split('\n\n').slice(1).join('\n\n'))).join('+')).filter((x) => !x.endsWith(':')).join(' ') || 'none'); });
});
describe('v2 additions', () => {
  it('shakshuka typed stew -> mismatch', () => expect(c({ name: 'شكشوكة بالبيض والطماطم', dishType: 'stew' })).toContain('DISHTYPE_MISMATCH'));
  it('ingredient list as a name', () => { expect(m('عدس بصل وثوم', 'عدس', 'بصل', 'ثوم')).toContain('NAME_IS_INGREDIENT_LIST'); expect(m('فول بالطماطم', 'فول', 'طماطم')).toEqual([]); });
});
import { isDishSpecificTip, lightQaCodes, normalizeDigits, pruneGenericTips, unifyRecipeDigits } from '../../functions/_lib/quality';
const qa = (o: object) => lightQaCodes({ name: 'مسقعة باذنجان', ingredients: ing('باذنجان', 'طماطم', 'بصل', 'زيت'), tips: ['غطي الطبق'], steps: [{ order: 1, instruction: 'قطّع الباذنجان' }], ...o } as never);
describe('light QA', () => {
  it('clean', () => expect(qa({})).toEqual([]));
  it('step mentions ingredient not listed', () => expect(qa({ steps: [{ order: 1, instruction: 'ضيف الجبنة فوق الباذنجان' }] })).toContain('STEP_UNKNOWN_INGREDIENT'));
  it('filler on a mandatory step', () => expect(qa({ steps: [{ order: 1, instruction: 'ممكن تقلي الباذنجان لو حابب' }] })).toContain('FILLER_ON_MANDATORY_STEP'));
  it('soaked dry fava in 10 min', () => expect(qa({ steps: [{ order: 1, instruction: 'اسلق الفول المنقوع لحد ما يستوي', durationMinutes: 10 }] })).toContain('UNREALISTIC_TIME'));
  it('olive on lentil/pasta', () => expect(qa({ name: 'شوربة عدس', ingredients: ing('عدس', 'زيتون') })).toContain('GARNISH_TEMPLATE'));
  it('garbled', () => { expect(qa({ tips: ['سيب الأكل يتشوا شوية'] })).toContain('GARBLED_WORD'); expect(qa({ tips: ['غطّ الطاسة وصُبّ الميّة'] })).not.toContain('GARBLED_WORD'); });
  it('optional garnish after state verb is not filler', () => expect(qa({ steps: [{ order: 1, instruction: 'لما الفول يستوي، ممكن تضيف زيتون' }] })).not.toContain('FILLER_ON_MANDATORY_STEP'));
  it('digits unified', () => { expect(normalizeDigits('١٠ دقايق و٥ ثواني')).toBe('10 دقايق و5 ثواني'); expect(unifyRecipeDigits({ description: '٢٠ دقيقة', steps: [{ instruction: '١٠' }], tips: ['٣'] })).toEqual({ description: '20 دقيقة', steps: [{ instruction: '10' }], tips: ['3'] }); });
});

describe('dish-specific tips (AI path)', () => {
  const dish = { name: 'ساندوتش بسطرمة', ingredients: [{ name: 'بسطرمة' }, { name: 'جبنة رومي' }], steps: [{ instruction: 'حمّر البسطرمة في الطاسة' }, { instruction: 'غطي الطاسة لحد ما الجبنة تسيح' }] };
  it('keeps a tip about this dish', () => { expect(isDishSpecificTip('البسطرمة والرومي مالحة، فمتزوّدش ملح', dish)).toBe(true); expect(isDishSpecificTip('سيح الجبنة على نار هادية عشان ماتفصلش زيت', dish)).toBe(true); });
  it('drops boilerplate that fits any dish', () => { expect(isDishSpecificTip('قدمه سخن وبالهنا', dish)).toBe(false); expect(isDishSpecificTip('استمتع بأكلك مع العيلة', dish)).toBe(false); expect(isDishSpecificTip('حافظ على الطعم', dish)).toBe(false); });
  it('prunes only the generic ones and reports the count', () => { const r = pruneGenericTips({ ...dish, tips: ['قدمه سخن', 'الجبنة الرومي بتملّح الأكل، خفف الملح', 'بالهنا والشفا'] }); expect(r.dropped).toBe(2); expect(r.recipe.tips).toEqual(['الجبنة الرومي بتملّح الأكل، خفف الملح']); });
  it('never invents a tip when all are generic', () => { const r = pruneGenericTips({ ...dish, tips: ['قدمه سخن'] }); expect(r.recipe.tips).toEqual([]); });
});
