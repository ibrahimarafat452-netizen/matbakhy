import { describe, expect, it } from 'vitest';
import { dishQualityCodes, languageCodes } from '../../functions/_lib/dish-quality';
const r = (o: any): any => ({ name: 'ممبار محشي بالأرز', description: 'ممبار محشي بالأرز والبهارات ويتطبخ في صلصة طماطم.', ingredients: [{ name: 'صلصة طماطم' }], steps: [{ instruction: 'نظف الممبار وحشيه بالأرز' }, { instruction: 'اطبخه في الصلصة' }], ...o });
describe('dish quality gate', () => {
  it('passes a good stuffed dish', () => expect(dishQualityCodes(r({}), 'ممبار محشي بالأرز')).toEqual([]));
  it('rejects the QA 3 ممبار dish', () => {
    const bad = r({ description: 'مسمار من المسمار، محشو بالأرز والبهارات', ingredients: [{ name: 'مربى طماطم' }], steps: [{ instruction: 'ضع الممبار في الحلة واطبخه' }] });
    expect(dishQualityCodes(bad, 'ممبار محشي بالأرز')).toEqual(expect.arrayContaining(['BAD_INGREDIENT_NAME', 'NO_STUFFING_STEP', 'RIDDLE_DESCRIPTION']));
  });
  it('بشاميل needs a béchamel step', () => {
    const b = r({ name: 'مكرونة بشاميل بالجمبري', steps: [{ instruction: 'اسلق المكرونة وضعها في الفرن' }] });
    expect(dishQualityCodes(b, 'مكرونة بالبشاميل والجمبري')).toContain('NO_BECHAMEL_STEP');
    expect(dishQualityCodes(r({ name: 'مكرونة بشاميل', steps: [{ instruction: 'حضر صلصة البشاميل من الزبدة والدقيق واللبن وادخلها الفرن' }] }), 'مكرونة بالبشاميل')).toEqual([]);
  });
  it('QA 3 ممبار: peeled like a vegetable and no real method', () => {
    const bad = r({ steps: [{ instruction: 'قشر الممبار وقطعه من الطرفين' }, { instruction: 'اطبخه ثم قدمه' }] });
    expect(dishQualityCodes(bad, 'ممبار محشي بالأرز')).toEqual(expect.arrayContaining(['MUMBAR_PEELED_LIKE_VEG', 'NO_STUFFING_STEP', 'MSA_THEN']));
  });
  it('QA 3 بشاميل: cornstarch, no flour, English word, dangling end, non-word', () => {
    const bad = r({ name: 'مكرونة بشاميل بالجمبري', description: 'مكرونة بشاميل.', steps: [{ instruction: 'اسلق المكرونة al dente' }, { instruction: 'اخلط النشا والماء، سيب.' }, { instruction: 'حطها في المجمّرة' }] });
    expect(dishQualityCodes(bad, 'مكرونة بالبشاميل والجمبري')).toEqual(expect.arrayContaining(['BAD_BECHAMEL_METHOD', 'BECHAMEL_WITH_STARCH', 'LATIN_WORD', 'DANGLING_PHRASE', 'NOT_EGYPTIAN']));
  });
  it('a proper Egyptian bechamel passes', () => {
    const ok = r({ name: 'مكرونة بشاميل بالجمبري', description: 'مكرونة فرن بالبشاميل والجمبري.', ingredients: [{ name: 'جمبري' }], steps: [{ instruction: 'سخّن الزبدة وحمّر الدقيق' }, { instruction: 'ضيف اللبن وقلّب لحد ما يتقل' }, { instruction: 'رص المكرونة في الصينية وغطيها بالجبنة وادخلها الفرن' }] });
    expect(dishQualityCodes(ok, 'مكرونة بالبشاميل والجمبري')).toEqual([]);
  });
  it('language gate alone flags diacritics in the description', () => expect(languageCodes(r({ description: 'أكلةٌ طيبة جدا.' }))).toContain('DIACRITICS_IN_DESCRIPTION'));
});
