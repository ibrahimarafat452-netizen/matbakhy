/** Authored dish templates: real recipes with fixed, tested steps, written and reviewed in advance.
 *  A template fills a small set of safe slots (protein, vegetable, starch) from what the cook actually picked;
 *  it never writes free-form text at request time and never asks an AI for anything. Cook times come from the
 *  authored per-protein rules below, never from a guess: raw poultry, red meat and fish each get their own.
 *  Default OFF: TEMPLATES_ENABLED gates serving them. */
import type { Recipe } from '../recipe-engine/schema';
import { CATALOG } from '../ingredients/taxonomy';
import { normalizeText } from '../ingredients/normalize';
import { slotOf, type Slot } from './families';

export interface SlotSpec { slot: Slot; required: boolean; /** what the dish says when the slot is empty */ hint: string }
export interface ProteinRule { minutes: number; done: string; safe: string }
/** Authored per-protein times (oven 200°C unless the template says otherwise) and doneness wording. */
export const PROTEIN_RULES: Record<string, ProteinRule> = {
  chicken: { minutes: 40, done: 'لحد ما الفراخ تستوي من جوه والعصارة تطلع صافية، مش وردية', safe: 'الفراخ لازم تستوي تمامًا: العصارة صافية والصدر ٧٥°م من جوه' },
  poultry_other: { minutes: 45, done: 'لحد ما تستوي من جوه والعصارة تطلع صافية', safe: 'الطيور لازم تستوي تمامًا من جوه' },
  beef: { minutes: 50, done: 'لحد ما اللحمة تطرى وتستوي من جوه', safe: 'اللحمة الحمرا محتاجة وقت كافي: من غير ما تفضل وردية من جوه' },
  minced: { minutes: 30, done: 'لحد ما الكفتة تستوي وتتشوح من بره', safe: 'اللحمة المفرومة لازم تستوي تمامًا من جوه' },
  fish: { minutes: 20, done: 'لحد ما السمك يتفتت بالشوكة ويبقى لونه مطفي', safe: 'السمك بيستوي بسرعة: متسيبهوش أكتر من اللازم عشان مينشفش' },
  veg_only: { minutes: 30, done: 'لحد ما الخضار يطرى وياخد لون', safe: '' },
};
/** The rule for a protein by its Arabic name (templates receive display names, never ids). */
const ruleFor = (ar: string): ProteinRule => {
  const id = CATALOG.find((c) => c.id === ar || normalizeText(c.nameAr) === normalizeText(ar))?.id ?? ar;
  if (id === 'chicken' || id === 'duck') return PROTEIN_RULES[id === 'chicken' ? 'chicken' : 'poultry_other']!;
  if (id === 'minced_beef') return PROTEIN_RULES.minced!;
  if (['beef', 'lamb'].includes(id)) return PROTEIN_RULES.beef!;
  if (['renga', 'tilapia', 'cod', 'sea_bass', 'bouri', 'mackerel', 'fish'].includes(id)) return PROTEIN_RULES.fish!;
  return PROTEIN_RULES.veg_only!;
};

export interface Template {
  id: string;
  dishType: Recipe['dishType'];
  mealTypes: Recipe['mealType'][];
  slots: SlotSpec[];
  /** the dish name, built from the filled slots in the order given */
  name: (filled: Partial<Record<Slot, string>>) => string;
  description: (filled: Partial<Record<Slot, string>>) => string;
  /** steps, written for the filled slots; `missing` names what the cook does not have */
  steps: (filled: Partial<Record<Slot, string>>) => Array<{ instruction: string; durationMinutes?: number }>;
  tips: (filled: Partial<Record<Slot, string>>) => string[];
}

/** Four templates to start: the ones an Egyptian kitchen actually reaches for on a thin fridge. */
export const TEMPLATES: Template[] = [
  {
    id: 'tpl-tray', dishType: 'grill', mealTypes: ['lunch', 'dinner'],
    slots: [{ slot: 'protein', required: true, hint: 'أي بروتين: فراخ أو لحمة أو سمك' }, { slot: 'veg', required: false, hint: 'أي خضار معاه' }, { slot: 'starch', required: false, hint: 'بطاطس أو رز جنبه' }],
    name: (f) => `صينية ${f.protein ?? ''} بالفرن${f.veg ? ` مع ${f.veg}` : ''}`.replace(/\s+/g, ' ').trim(),
    description: (f) => `${f.protein ?? ''} و${f.veg ?? ''} في صينية واحدة في الفرن، أكلة بيت بسيطة ومشبعة.`,
    steps: (f) => {
      const r = ruleFor(f.protein ?? '');
      return [
        { instruction: `سخّن الفرن على ٢٠٠°م. اغسل ${f.veg ?? 'الخضار'} وقطّعه حتت متوسطة.` },
        { instruction: `تبّل ${f.protein ?? 'البروتين'} بملح وفلفل وتوم وزيت، وسيبه ١٠ دقايق ياخد الطعم.`, durationMinutes: 10 },
        { instruction: `رتّب ${f.veg ?? 'الخضار'} في الصينية وحط ${f.protein ?? 'البروتين'} فوقه${f.starch ? `، وضيف ${f.starch} مقطّع` : ''}.` },
        { instruction: `غطّي الصينية بورق فويل وادخلها الفرن ${r.minutes} دقيقة.`, durationMinutes: r.minutes },
        { instruction: `شيل الفويل وسيبها ١٠ دقايق كمان تاخد لون، وبعدها طلّعها. ${r.done}.`, durationMinutes: 10 },
      ];
    },
    tips: (f) => {
      const r = ruleFor(f.protein ?? '');
      return [r.safe, 'لو الخضار طلع سايح زيادة، صفّي المية الزايدة قبل ما تحط البروتين.'].filter(Boolean);
    },
  },
  {
    id: 'tpl-shakshuka', dishType: 'eggs', mealTypes: ['breakfast', 'dinner'],
    slots: [{ slot: 'egg', required: true, hint: 'بيض' }, { slot: 'veg', required: true, hint: 'طماطم أو أي خضار' }, { slot: 'dairy', required: false, hint: 'جبنة فوق الوش' }],
    name: () => 'شكشوكة بالطماطم',
    description: () => 'بيض متسبّك في صلصة طماطم وخضار، فطار سريع على النار.',
    steps: (f) => [
      { instruction: `حمّر بصل وتوم في زيت على نار متوسطة لحد ما يطلع ريحتهم.` },
      { instruction: `ضيف ${f.veg ?? 'الطماطم'} المقطّع وسيبها ١٠ دقايق لحد ما تعمل صلصة.`, durationMinutes: 10 },
      { instruction: `اعمل حفر في الصلصة واكسر فيها ${f.egg ?? 'البيض'}، وغطّي الطاسة.`, durationMinutes: 6 },
      { instruction: `سيبها ٦-٧ دقايق لحد ما البياض يتماسك و${f.dairy ? `رشّ ${f.dairy}` : 'من غير جبنة'}.`, durationMinutes: 7 },
    ],
    tips: () => ['نار هادية هي السر: البياض يتماسك والصفار يفضل طري.', 'لو الصلصة نشفت، ضيف شوية مية سخنة بس مش كتير.'],
  },
  {
    id: 'tpl-pasta', dishType: 'pasta', mealTypes: ['lunch', 'dinner'],
    slots: [{ slot: 'starch', required: true, hint: 'مكرونة أو رز' }, { slot: 'veg', required: false, hint: 'طماطم أو خضار للصلصة' }, { slot: 'protein', required: false, hint: 'فراخ أو لحمة مفرومة' }],
    name: (f) => `${f.starch ?? 'مكرونة'} بصلصة البيت${f.protein ? ` بال${f.protein}` : ''}`,
    description: () => 'طبق مكرونة بصلصة طماطم بيتية، يتعمل في نص ساعة.',
    steps: (f) => [
      { instruction: `اسلق ${f.starch ?? 'المكرونة'} في مية مغلية بالملح حسب الوقت المكتوب على العلبة.` },
      { instruction: `في طاسة تانية حمّر بصل وتوم، وضيف ${f.veg ?? 'الطماطم'} وصلصة طماطم وتبهيرات، وسيبها ١٥ دقيقة.`, durationMinutes: 15 },
      { instruction: f.protein ? `شوّح ${f.protein} في طاسة لوحده لحد ما يستوي، وبعدين ضيفه على الصلصة.` : 'الصلصة لوحدها كفاية، ولو عندك بروتين شوّحه وضيفه.', durationMinutes: f.protein ? 12 : undefined },
      { instruction: `صفّي ${f.starch ?? 'المكرونة'} واقلبه في الصلصة على نار هادية دقيقة، وقدمه.`, durationMinutes: 2 },
    ],
    tips: () => ['سيب شوية من مية السلق: بتظبط قوام الصلصة.', 'الصلصة تحلى لو سببتها على نار هادية مدة أطول.'],
  },
  {
    id: 'tpl-stew', dishType: 'stew', mealTypes: ['lunch', 'dinner'],
    slots: [{ slot: 'veg', required: true, hint: 'أي خضار' }, { slot: 'protein', required: false, hint: 'لحمة أو فراخ لو متوفرة' }, { slot: 'starch', required: false, hint: 'رز جنبه' }],
    name: (f) => `طاجن ${f.veg ?? 'خضار'}${f.protein ? ` بال${f.protein}` : ' بالصلصة'}`,
    description: () => 'خضار مطبوخ في صلصة طماطم على نار هادية، طاجن بيت مصري.',
    steps: (f) => [
      { instruction: `حمّر بصل وتوم في شوية زيت، وضيف صلصة طماطم وتبهيرات.` },
      { instruction: `ضيف ${f.veg ?? 'الخضار'} المقطّع وقلّبه في الصلصة دقيقتين.`, durationMinutes: 2 },
      { instruction: f.protein ? `ضيف ${f.protein} وقلّبه، وبعدين ضيف مية سخنة تغطي الخضار.` : 'ضيف مية سخنة تغطي الخضار بالظبط.', durationMinutes: f.protein ? 5 : undefined },
      { instruction: `غطّي الطاجن وسيبه على نار هادية ${f.protein ? ruleFor(f.protein).minutes : 25} دقيقة.`, durationMinutes: f.protein ? ruleFor(f.protein).minutes : 25 },
      { instruction: `اتأكد إن الخضار استوى${f.protein ? ` و${ruleFor(f.protein).done}` : ''}، وقدمه${f.starch ? ` مع ${f.starch}` : ''}.` },
    ],
    tips: (f) => [f.protein ? ruleFor(f.protein).safe : 'الخضار بيستوي أسرع لو قطعته حتت صغيرة متساوية.', 'الطاجن بيحلى لو سبته يستريح ١٠ دقايق قبل التقديم.'].filter(Boolean),
  },
  {
    id: 'tpl-omelette', dishType: 'eggs', mealTypes: ['breakfast', 'dinner'],
    slots: [{ slot: 'egg', required: true, hint: 'بيض' }, { slot: 'veg', required: false, hint: 'بصل أو خضار' }, { slot: 'dairy', required: false, hint: 'جبنة' }],
    name: (f) => `عجة${f.veg ? ` بال${f.veg}` : ' بالبصل'}${f.dairy ? ` بال${f.dairy}` : ''}`,
    description: () => 'بيض مخفوق مع بصل وخضار، عجة سريعة على النار.',
    steps: (f) => [
      { instruction: `اخفق ${f.egg ?? 'البيض'} بملح وفلفل.` },
      { instruction: `حمّر ${f.veg ?? 'بصل'} مقطّع صغير في شوية زيت لحد ما يطرى.`, durationMinutes: 5 },
      { instruction: `صبّ البيض فوقه وغطّي الطاسة على نار هادية.`, durationMinutes: 5 },
      { instruction: `لحد ما يتماسك من فوق${f.dairy ? `، ورشّ ${f.dairy} في آخر دقيقة` : ''}، واقلبه في طبق.`, durationMinutes: 2 },
    ],
    tips: () => ['نار هادية عشان العجة متتحرقش من تحت وتفضل طرية.', 'لو عندك جبنة، رشّها في آخر دقيقة عشان تسيح.'],
  },
  {
    id: 'tpl-soup', dishType: 'soup', mealTypes: ['lunch', 'dinner', 'breakfast'],
    slots: [{ slot: 'protein', required: true, hint: 'عدس أو حمص أو أي بقول' }, { slot: 'veg', required: false, hint: 'جزر أو كرفس' }, { slot: 'starch', required: false, hint: 'عيش محمص' }],
    name: (f) => `شوربة ${f.protein ?? ''}`,
    description: () => 'شوربة بقول بيتية، بتتغلّب في الخلاط وبتقدم سخنة.',
    steps: (f) => [
      { instruction: `اغسل ${f.protein ?? 'البقول'} وسيبه منقوع لو محتاج، وحمّر بصل وتوم في زيت.` },
      { instruction: `ضيف ${f.protein ?? 'البقول'}${f.veg ? ` و${f.veg}` : ''} ومية سخنة تغطيهم، وتبهيرات.` },
      { instruction: `سيبه يغلي على نار هادية ${f.protein === 'lentils' ? '٢٥' : '٤٠'} دقيقة لحد ما يطرى.`, durationMinutes: f.protein === 'lentils' ? 25 : 40 },
      { instruction: `اضربها في الخلاط لحد ما تبقى ناعمة، ورجّعها على النار دقيقتين${f.starch ? `، وقدمها مع ${f.starch}` : ''}.`, durationMinutes: 2 },
    ],
    tips: () => ['الشوربة تتقل لو سيبتها على النار، خففها بمية سخنة.', 'عصرة ليمون في الآخر بتفرق في الطعم.'],
  },
];

/** Which template slots a set of picks can fill, and which are still missing. */
export function slotsFrom(picks: ReadonlySet<string>): { filled: Partial<Record<Slot, string>>; open: Slot[] } {
  const filled: Partial<Record<Slot, string>> = {};
  for (const id of picks) {
    const s = slotOf(id);
    if (s && !filled[s]) filled[s] = id;
  }
  return { filled, open: (['protein', 'veg', 'starch', 'egg', 'dairy'] as Slot[]).filter((s) => !filled[s]) };
}

