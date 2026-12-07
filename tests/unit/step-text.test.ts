import { describe, it, expect } from 'vitest';
import { cleanStep, stepNeedsAmount, inlineStep } from '../../src/ui/components/ux2/stepText';

const ings = [
  { name: 'جبنة شيدر', quantity: 100, unit: 'g' },
  { name: 'جزر', quantity: 1, unit: 'piece' },
  { name: 'بسلة', quantity: 250, unit: 'g' },
  { name: 'ملح', quantity: null, unit: null },
];

describe('cleanStep — the parentheses a cook does not need', () => {
  it('drops the «وقت سلبي مش محسوب» aside and keeps the sentence whole', () => {
    expect(cleanStep('غطيها وارتاحها نص ساعة على الأقل (وقت سلبي مش محسوب).')).toBe('غطيها وارتاحها نص ساعة على الأقل.');
  });

  it('keeps a parenthesis that carries a measure', () => {
    expect(cleanStep('اسلقها (حوالي 15-20 دقيقة) على نار متوسطة.')).toBe('اسلقها (حوالي 15-20 دقيقة) على نار متوسطة.');
  });

  it('keeps a short ingredient alternative', () => {
    expect(cleanStep('حط الفرخة (أو أوراك) في الصينية.')).toBe('حط الفرخة (أو أوراك) في الصينية.');
  });

  it('drops a doneness aside that is not a food', () => {
    expect(cleanStep('حمر الدقيق لحد ما ياخد لون دهبي فاتح (مش غامق ولا أبيض)، وضيف اللبن.')).toBe('حمر الدقيق لحد ما ياخد لون دهبي فاتح، وضيف اللبن.');
  });

  it('keeps a parenthesis that names a food the dish uses', () => {
    expect(cleanStep('صب البشاميل السادة (من غير جبنة جواه).', ings)).toBe('صب البشاميل السادة (من غير جبنة جواه).');
    expect(cleanStep('صب البشاميل السادة (من غير جبنة جواه).', [])).toBe('صب البشاميل السادة.');
  });
});

describe('cleanStep — no thermometer talk', () => {
  it('drops the thermometer clause and keeps the doneness test', () => {
    expect(cleanStep('تأكد إن الفراخ استوت من جوه، والترمومتر في أتخن حتة يقول 74 درجة لو معاك.')).toBe('تأكد إن الفراخ استوت من جوه.');
  });

  it('leaves a real oven temperature alone', () => {
    expect(cleanStep('سخن الفرن على 180 درجة.')).toBe('سخن الفرن على 180 درجة.');
  });
});

describe('stepNeedsAmount — only where an amount can go wrong', () => {
  it('shows amounts on an adding step', () => {
    expect(stepNeedsAmount('ضيف الجزر والبسلة.', ings)).toBe(true);
  });
  it('shows nothing on a wait step', () => {
    expect(stepNeedsAmount('غطّي 30 دقيقة.', ings)).toBe(false);
  });
  it('shows nothing on a heating step', () => {
    expect(stepNeedsAmount('سخن الفرن على 180 درجة.', ings)).toBe(false);
  });
  it('shows nothing when the step names no ingredient', () => {
    expect(stepNeedsAmount('حطها في التلاجة.', ings)).toBe(false);
  });
});

describe('inlineStep — the amount inside the sentence', () => {
  it('puts the amount right after the ingredient', () => {
    expect(inlineStep('ضيف الجزر والبسلة.', ings)).toBe('ضيف الجزر واحد والبسلة ٢٥٠ جرام.');
  });
  it('does not repeat a quantity the step already states', () => {
    expect(inlineStep('ضيف الصلصة وكوب مية والملح.', ings)).toBe('ضيف الصلصة وكوب مية والملح.');
  });
});
