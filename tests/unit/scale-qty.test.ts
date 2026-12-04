import { describe, expect, it } from 'vitest';
import { scaleIngredientText as s } from '@/lib/recipe-engine/scaleQty';

describe('scaleIngredientText', () => {
  it('leaves unscalable lines and factor 1 untouched', () => {
    expect(s('ملح', 2)).toBe('ملح'); expect(s('رشة فلفل', 2)).toBe('رشة فلفل'); expect(s('2 كوب أرز', 1)).toBe('2 كوب أرز'); expect(s('بصلة', 3)).toBe('3 بصلات');
  });
  it('scales numbers, ranges and fraction words with kitchen rounding', () => {
    expect(s('2 كوب أرز', 2)).toBe('4 أكواب أرز');
    expect(s('2 كوب أرز', 1.5)).toBe('3 أكواب أرز');
    expect(s('ربع كوب زيت', 2)).toBe('نص كوب زيت');
    expect(s('نص كوب سكر', 3)).toBe('1.5 كوب سكر');
    expect(s('4-5 فصوص ثوم', 2)).toBe('8-10 فصوص ثوم');
    expect(s('٣ معلقة سمن', 2)).toBe('6 معالق سمن');
  });
  it('rounds grams to sensible steps and keeps kilos readable', () => {
    expect(s('500 جرام لحمة', 1.25)).toBe('650 جرام لحمة');
    expect(s('1 كيلو بطاطس', 1.5)).toBe('1.5 كيلو بطاطس');
  });
  it('turns dual units into a number plus the singular unit', () => {
    expect(s('معلقتين زيت', 2)).toBe('4 معالق زيت');
    expect(s('كوبين مية', 1.5)).toBe('3 أكواب مية');
  });
  it('agrees the counted noun with the number: 1 singular, 2 dual, 3-10 plural, 11+ singular', () => {
    expect(s('4 فصوص ثوم', 4)).toBe('16 فص ثوم');
    expect(s('1 فص ثوم', 2)).toBe('فصين ثوم');
    expect(s('2 فص ثوم', 1.5)).toBe('3 فصوص ثوم');
    expect(s('3 كوب مية', 4)).toBe('12 كوب مية');
    expect(s('2 كوب أرز', 0.5)).toBe('1 كوب أرز');
  });
  it('shrinks for fewer servings', () => {
    expect(s('4 كوب مية', 0.5)).toBe('كوبين مية');
    expect(s('نص كوب سكر', 0.5)).toBe('ربع كوب سكر');
  });
});
