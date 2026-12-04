import { describe, expect, it } from 'vitest';
import { dishQualityCodes } from '../../functions/_lib/dish-quality';
const r = (o: any): any => ({ name: 'ممبار محشي بالأرز', description: 'ممبار محشي بالأرز والبهارات ويتطبخ في صلصة طماطم.', ingredients: [{ name: 'صلصة طماطم' }], steps: [{ instruction: 'نظف الممبار وحشيه بالأرز' }, { instruction: 'اطبخه في الصلصة' }], ...o });
describe('dish quality gate', () => {
  it('passes a good stuffed dish', () => expect(dishQualityCodes(r({}), 'ممبار محشي بالأرز')).toEqual([]));
  it('rejects the QA 3 ممبار dish', () => {
    const bad = r({ description: 'مسمار من المسمار، محشو بالأرز والبهارات', ingredients: [{ name: 'مربى طماطم' }], steps: [{ instruction: 'ضع الممبار في الحلة واطبخه' }] });
    expect(dishQualityCodes(bad, 'ممبار محشي بالأرز').sort()).toEqual(['BAD_INGREDIENT_NAME', 'NO_STUFFING_STEP', 'RIDDLE_DESCRIPTION']);
  });
  it('بشاميل needs a béchamel step', () => {
    const b = r({ name: 'مكرونة بشاميل بالجمبري', steps: [{ instruction: 'اسلق المكرونة وضعها في الفرن' }] });
    expect(dishQualityCodes(b, 'مكرونة بالبشاميل والجمبري')).toContain('NO_BECHAMEL_STEP');
    expect(dishQualityCodes(r({ name: 'مكرونة بشاميل', steps: [{ instruction: 'حضر صلصة البشاميل من الزبدة والدقيق واللبن' }] }), 'مكرونة بالبشاميل')).toEqual([]);
  });
});
