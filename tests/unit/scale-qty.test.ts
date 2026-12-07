import { describe, expect, it } from 'vitest';
import { scaleIngredientText as s } from '@/lib/recipe-engine/scaleQty';

describe('scaleIngredientText', () => {
  it('leaves unscalable lines and factor 1 untouched', () => {
    expect(s('ملح', 2)).toBe('ملح'); expect(s('رشة فلفل', 2)).toBe('رشة فلفل'); expect(s('2 كوب أرز', 1)).toBe('2 كوب أرز'); expect(s('بصلة', 3)).toBe('٣ بصلات');
  });
  it('scales numbers, ranges and fraction words with kitchen rounding', () => {
    expect(s('2 كوب أرز', 2)).toBe('٤ أكواب أرز');
    expect(s('2 كوب أرز', 1.5)).toBe('٣ أكواب أرز');
    expect(s('ربع كوب زيت', 2)).toBe('نص كوب زيت');
    expect(s('نص كوب سكر', 3)).toBe('كوب ونص سكر');
    expect(s('4-5 فصوص ثوم', 2)).toBe('٨-١٠ فصوص ثوم');
    expect(s('٣ معلقة سمن', 2)).toBe('٦ معالق سمن');
  });
  it('rounds grams to sensible steps and keeps kilos readable', () => {
    expect(s('500 جرام لحمة', 1.25)).toBe('٦٢٥ جرام لحمة');
    expect(s('1 كيلو بطاطس', 1.5)).toBe('كيلو ونص بطاطس');
  });
  it('turns dual units into a number plus the singular unit', () => {
    expect(s('معلقتين زيت', 2)).toBe('٤ معالق زيت');
    expect(s('كوبين مية', 1.5)).toBe('٣ أكواب مية');
  });
  it('agrees the counted noun with the number: 1 singular, 2 dual, 3-10 plural, 11+ singular', () => {
    expect(s('4 فصوص ثوم', 4)).toBe('١٦ فص ثوم');
    expect(s('1 فص ثوم', 2)).toBe('فصين ثوم');
    expect(s('2 فص ثوم', 1.5)).toBe('٣ فصوص ثوم');
    expect(s('3 كوب مية', 4)).toBe('١٢ كوب مية');
    expect(s('2 كوب أرز', 0.5)).toBe('١ كوب أرز');
  });
  it('shrinks for fewer servings', () => {
    expect(s('4 كوب مية', 0.5)).toBe('كوبين مية');
    expect(s('نص كوب سكر', 0.5)).toBe('ربع كوب سكر');
  });
});
