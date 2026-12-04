/** Food map strings (Arabic only). */
export const M = {
  /** The map's name, in one place: the owner picked «سفرة مصر» (2026-12-03). */
  name: 'سفرة مصر',
  entry: 'سفرة مصر', entrySub: 'من البحر لأسوان',
  kicker: 'سفرة مصر', title: 'من البحر لأسوان', sub: 'كل محطة بتحكي حكاية أكل',
  progress: (n: number) => `وصلت للمحطة ${n} من 6`, hello: 'يلا نبحر!',
  stationState: { visited: 'تمت زيارتها', current: 'المحطة الحالية', upcoming: 'لسه' },
  station: (i: number) => `المحطة ${i} من 6`, cardTag: 'طبق المحطة',
  read: 'اقرأ الحكاية', find: 'دوّر على الأكلة', backToMap: 'ارجع للمحطة على الخريطة', close: 'قفل',
  extrasHead: 'أكلات تانية من المحافظة', extrasLabel: 'أكلات تانية من المحافظة، اسحب لتشوف الباقي', dishStory: 'حكاية الأكلة', findTitle: (d: string) => `دوّر على ${d}`, loading: 'بنفتح المكتبة...', empty: 'مفيش أكلة بالاسم ده في المكتبة دلوقتي.', common: (s: string) => `مكونات شائعة: ${s}`,
  credit: 'تم الإنشاء بواسطة المهندس إبراهيم عرفات', mapLabel: 'خريطة من البحر لأسوان: ست محطات أكل',
} as const;
