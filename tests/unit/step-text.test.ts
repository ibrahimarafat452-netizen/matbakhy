import { describe, it, expect } from 'vitest';
import { cleanStep, stepNeedsAmount, inlineStep, stepAmountLine } from '../../src/ui/components/ux2/stepText';

const ings = [
  { name: 'فراخ', quantity: 500, unit: 'g' },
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
  it('swaps the thermometer for a sensory test when the step has none', () => {
    expect(cleanStep('تأكد إن الفراخ استوت من جوه، والترمومتر في أتخن حتة يقول 74 درجة لو معاك.', ings)).toBe(
      'تأكد إن الفراخ استوت من جوه، استوت لما العصارة تطلع صافية واللحم يبقى أبيض من جوه جنب العظم.',
    );
  });
  it('keeps the step\'s own doneness test and only drops the thermometer', () => {
    expect(cleanStep('اتأكد إن الفراخ استوت من جوه والعصارة صافية، والترمومتر في أتخن حتة يقول 74 درجة لو معاك، وقدمها مع أرز أبيض.', ings)).toBe(
      'اتأكد إن الفراخ استوت من جوه والعصارة صافية، وقدمها مع أرز أبيض.',
    );
  });
  it('adds no doneness line when the dish has no meat', () => {
    expect(cleanStep('سخن الزيت كويس (لو عندك ترمومتر 180 درجة، أو طرف معلقة خشب يطلع حواليه فقاقيع) واضغط أصابع.', [])).toBe(
      'سخن الزيت كويس (أو طرف معلقة خشب يطلع حواليه فقاقيع) واضغط أصابع.',
    );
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

describe('stepAmountLine — a counted phrase, not a number next to a noun', () => {
  it('one piece is the singular noun alone', () => {
    expect(stepAmountLine({ name: 'جزر', quantity: 1, unit: 'piece' })).toBe('جزرة');
    expect(stepAmountLine({ name: 'بصل شرايح', quantity: 1, unit: 'piece' })).toBe('بصلة شرايح');
  });
  it('two pieces is the dual', () => {
    expect(stepAmountLine({ name: 'ورق لورا', quantity: 2, unit: 'piece' })).toBe('ورقتين لورا');
    expect(stepAmountLine({ name: 'بصل', quantity: 2, unit: 'piece' })).toBe('بصلتين');
  });
  it('three pieces keeps a number, spices count in حبات', () => {
    expect(stepAmountLine({ name: 'بطاطس', quantity: 3, unit: 'piece' })).toBe('٣ بطاطس');
    expect(stepAmountLine({ name: 'حبهان', quantity: 3, unit: 'piece' })).toBe('٣ حبات حبهان');
  });
  it('four and up is untouched', () => {
    expect(stepAmountLine({ name: 'بصل', quantity: 4, unit: 'piece' })).toBe('أربعة بصل');
  });
});
