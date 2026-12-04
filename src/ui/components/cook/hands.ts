/** Spot art picker for the cooking screen (designer hands-map.js v1, typed). Keywords are pre-normalised; first match wins; default is h-serve. */
const HANDS_ART: { id: string; kw: string[] }[] = [
  { id: 'h-fry', kw: ['قلي', 'اقلي', 'يقلي', 'تقلا', 'تحمير', 'حمر', 'شوح', 'زيت سخن', 'زيت حامي'] },
  { id: 'h-bake', kw: ['فرن', 'اخبز', 'خبز', 'يخبز', 'صينيه فرن', 'تسويه فرن'] },
  { id: 'h-knead', kw: ['عجن', 'اعجن', 'عجينه'] },
  { id: 'h-wash', kw: ['اغسل', 'غسل', 'يغسل', 'اشطف', 'شطف'] },
  { id: 'h-chop', kw: ['قطع', 'تقطيع', 'فرم', 'افرم', 'شرايح', 'مكعبات', 'بشر', 'ابشر', 'دق', 'هرس', 'اهرس'] },
  { id: 'h-season', kw: ['تبل', 'تتبيل', 'تتبيله', 'بهارات', 'رش', 'ملح', 'فلفل', 'كمون', 'نقع', 'انقع', 'عصير ليمون'] },
  { id: 'h-stir', kw: ['قلب', 'حرك', 'تقليب', 'امزج', 'اخلط', 'مزج'] },
  { id: 'h-serve', kw: ['قدم', 'تقديم', 'اسكب', 'صب', 'يقدم', 'رص', 'زين'] },
];
export const normalizeAr = (s: string): string =>
  (s || '').replace(/[\u064B-\u0652\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').toLowerCase();
export function pickHandArt(stepText: string): string {
  const t = normalizeAr(stepText);
  for (const a of HANDS_ART) if (a.kw.some((k) => t.includes(k))) return a.id;
  return 'h-serve';
}
