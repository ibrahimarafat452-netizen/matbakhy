import { ingredientLine, type LineIngredient } from './ingredientLine';
import { fuzzyMatchCatalog, matchCatalog } from '@/lib/ingredients/taxonomy';

/** Which ingredients does this step use? Library steps rarely carry amounts, so the steps screen lists the ingredients a step mentions,
 *  with the amount scaled to the servings chosen outside. Matching is by the ingredient's main word (first word that is not a number or a measure). */
const SKIP = new Set(['كبيره', 'كبيرة', 'صغيره', 'صغيرة', 'متوسطه', 'متوسطة', 'معلقه', 'معلقة', 'ملعقه', 'ملعقة', 'معالق', 'جرام', 'كيلو', 'كوب', 'اكواب', 'أكواب', 'فص', 'فصوص', 'حبه', 'حبة', 'حبات', 'ورقه', 'ورقة', 'قطعه', 'قطعة', 'قطع', 'نص', 'نصف', 'ربع', 'شوية', 'رشه', 'رشة', 'علبه', 'علبة', 'حزمه', 'حزمة', 'من', 'او', 'أو', 'و', 'مفروم', 'مقطع', 'مقطعة', 'مبشور', 'مبشورة', 'ناعم', 'ناعمة', 'مسلوق', 'مسلوقة', 'مفرومة', 'مقطعه', 'حلقات', 'مكعبات', 'سايح', 'سائح', 'سخن', 'ساخن', 'بارد', 'طازجة', 'طازج']);
export const norm = (w: string) => w.replace(/[\u064B-\u065F]/g, '').replace(/^[وبل]?ال/, '').replace(/[ةه]$/, '').replace(/[أإآ]/g, 'ا');
function mainWord(name: string): string {
  for (const raw of name.replace(/[()،,]/g, ' ').split(/\s+/)) {
    if (!raw || /[0-9٠-٩/.]/.test(raw) || SKIP.has(raw)) continue;
    const w = norm(raw);
    if (w.length >= 3) return w;
  }
  return '';
}
/** Every word this ingredient can be called by: its own main word, plus the catalog's name and aliases. Ibrahim via main
 *  2026-12-07: a step that mentions the ingredient must show its amount, and «الفراخ» in a step never matched an ingredient
 *  written «فرخة (أو أوراك)» when only the first word was compared. */
export function wordsOf(name: string): string[] {
  const out = new Set<string>();
  const mw = mainWord(name);
  if (mw) out.add(mw);
  const hits = [matchCatalog(name) ?? fuzzyMatchCatalog(name)];
  for (const raw of name.replace(/[()،,]/g, ' ').split(/\s+/)) hits.push(matchCatalog(raw));
  for (const hit of hits) {
    if (!hit) continue;
    for (const raw of [hit.nameAr, ...hit.aliases]) {
      for (const w of raw.replace(/[()،,]/g, ' ').split(/\s+/)) {
        const n = norm(w);
        if (n.length >= 3 && !SKIP.has(w)) out.add(n);
      }
    }
  }
  return [...out];
}

export function stepIngredients(step: string, ingredients: LineIngredient[], factor: number, max = 6): string[] {
  const text = step.split(/\s+/).map(norm);
  const out: string[] = [];
  for (const ing of ingredients) {
    const words = wordsOf(ing.name);
    if (!words.length || out.length >= max) continue;
    const hit = words.some((w) => text.some((t) => t === w || (w.length >= 4 && (t.startsWith(w) || (w.startsWith(t) && t.length >= 4)))));
    if (hit) out.push(ingredientLine(ing, factor));
  }
  return out;
}
