import { ingredientLine, type LineIngredient } from './ingredientLine';

/** Which ingredients does this step use? Library steps rarely carry amounts, so the steps screen lists the ingredients a step mentions,
 *  with the amount scaled to the servings chosen outside. Matching is by the ingredient's main word (first word that is not a number or a measure). */
const SKIP = new Set(['كبيره', 'كبيرة', 'صغيره', 'صغيرة', 'متوسطه', 'متوسطة', 'معلقه', 'معلقة', 'ملعقه', 'ملعقة', 'معالق', 'جرام', 'كيلو', 'كوب', 'اكواب', 'أكواب', 'فص', 'فصوص', 'حبه', 'حبة', 'حبات', 'ورقه', 'ورقة', 'قطعه', 'قطعة', 'قطع', 'نص', 'نصف', 'ربع', 'شوية', 'رشه', 'رشة', 'علبه', 'علبة', 'حزمه', 'حزمة', 'من', 'او', 'أو', 'و', 'مفروم', 'مقطع', 'مقطعة', 'مبشور', 'مبشورة', 'ناعم', 'ناعمة', 'مسلوق', 'مسلوقة', 'مفرومة', 'مقطعه', 'حلقات', 'مكعبات', 'سايح', 'سائح', 'سخن', 'ساخن', 'بارد', 'طازجة', 'طازج']);
const norm = (w: string) => w.replace(/[\u064B-\u065F]/g, '').replace(/^[وبل]?ال/, '').replace(/[ةه]$/, '').replace(/[أإآ]/g, 'ا');
function mainWord(name: string): string {
  for (const raw of name.replace(/[()،,]/g, ' ').split(/\s+/)) {
    if (!raw || /[0-9٠-٩/.]/.test(raw) || SKIP.has(raw)) continue;
    const w = norm(raw);
    if (w.length >= 3) return w;
  }
  return '';
}
export function stepIngredients(step: string, ingredients: LineIngredient[], factor: number, max = 6): string[] {
  const text = step.split(/\s+/).map(norm);
  const out: string[] = [];
  for (const ing of ingredients) {
    const w = mainWord(ing.name);
    if (!w || out.length >= max) continue;
    if (text.some((t) => t === w || (w.length >= 4 && (t.startsWith(w) || w.startsWith(t) && t.length >= 4)))) out.push(ingredientLine(ing, factor));
  }
  return out;
}
