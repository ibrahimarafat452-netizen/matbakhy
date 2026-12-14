/** Final copy for the unified world layer (designer unified-copy, approved by main 2026-12-02 09:42), keys as in the file.
 *  Latin digits, «اقتراح النهارده», no numeric points. Scene-level copy stays in S (fridge/stove/fageny/daftar/rating). */
export const W = {
  intro: {
    bubble1: 'أهلاً! أنا سندس، وده مطبخ سندس',
    bubble2: 'كل يوم بنحل سؤال واحد: هناكل إيه النهارده؟',
    bubble3: 'بتختار وجبتك، وبتحدد اللي في تلاجتك، وأنا بطلعلك أكلة تعملها على طول',
    skip: 'تخطي',
    point: 'اختار وجبتك من اللوحة',
  },
  greet: {
    morning: ['صباح الفل! ناكل إيه النهارده؟', 'صباح الهنا! مطبخي صاحي من بدري'],
    noon: ['الغداء قرب! جهّز شهيتك', 'ضهرية حلوة! عندك إيه في التلاجة النهارده؟'],
    evening: ['مساء الهنا! نحضّر العشاء؟', 'مساء هادي... أكلة حلوة تكمل اليوم؟'],
    night: ['ليلة سعيدة! بالهنا مقدمًا', 'سهران معانا؟ نلاقي لك أكلة'],
  },
  board: { title: 'وجبتك إيه؟', breakfast: 'فطار', lunch: 'غداء', dinner: 'عشاء', picked: 'تمام! يلا على التلاجة' },
  context: { back: '↩' },
  point: { fridge: 'دي التلاجة... قلّب فيها!', board: 'اختار وجبتك من اللوحة', tagine: 'تحت الغطاء ده مفاجأة!', daftar: 'ده دفتري... كل أكلاتك هنا', stoveFirstMeal: 'البوتاجاز مستني وجبتك... اختارها من اللوحة الأول', stoveNoDishes: 'لسه مفيش أكلات... يلا نختار من التلاجة' },
  cheer: { pick: 'اختيار حلو!', result: 'يا سلام، دي تطلع أكلة!', stamp: 'اتسجلت في أكلاتي!', done: 'بالهنا والشفا!' },
  stir: ['نقلّب كده على مهلك...', 'الريحة وصلت لحد عندي!', 'شوية كمان وتخلص'],
  suggest: { title: (dish: string) => `اقتراح النهارده: ${dish}` },
  daftar: { badgeNew: 'جديدة!', badgeWeek: 'أكلة الأسبوع', empty: 'لسه فاضي… يلا نطبخ حاجة!' },
  empty: { results: 'مفيش أكلة بالمكونات دي... جرّب تضيف صنف', hint: 'البروتين والنشويات بيفتحوا أكلات كتير' },
  error: { generic: 'حصلت مشكلة... جرّب تاني', offline: 'يبدو إن النت فصل... جرّب تاني لما يرجع' },
} as const;

// main 2026-12-05: the count chips use Arabic-Indic digits like the rest of the app (the /map story, the stove
// context, the fridge counts), not Latin ones. The duals stay words - «مكونين» / «فردين» - because a numeral plus a
// plural reads wrong in Egyptian Arabic at 2; from three to ten the plural form, above ten the singular.
const arCount = (n: number): string => n.toLocaleString('ar-EG-u-nu-latn'); // Ibrahim via main 2026-12-14 (point 11): Latin digits, ٥ is unreadable
/** «{n} مكونات» / «مكون واحد» / «مكونين» (copy §3) */
export const ingChip = (n: number): string => (n === 1 ? 'مكون واحد' : n === 2 ? 'مكونين' : `${arCount(n)} ${n <= 10 ? 'مكونات' : 'مكون'}`);
/** «{n} أفراد» / «فرد واحد» / «فردين» */
export const servChip = (n: number): string => (n === 1 ? 'فرد واحد' : n === 2 ? 'فردين' : `${arCount(n)} ${n <= 10 ? 'أفراد' : 'فرد'}`);
/** «{n} أيام ورا بعض!» / «أول يوم في السلسلة!» / «يومين ورا بعض!» */

export type DayPeriod = 'morning' | 'noon' | 'evening' | 'night';
/** Greeting periods (spec §3 final hours): morning 5-12, noon 12-17, evening 17-24, night 0-5. */
export function periodOf(hour: number): DayPeriod {
  return hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'noon' : hour >= 17 ? 'evening' : 'night';
}
/** Two variants per period, alternating by day (day index = whole days since epoch, local). */
export const greetingFor = (hour: number, dayIndex: number): string => W.greet[periodOf(hour)][Math.abs(dayIndex) % 2]!;
