/** Resolve a written ingredient line ("نص كيلو لحمة مفرومة", "2 فص ثوم مفروم") to a catalog id.
 *  Recipe lines carry quantities, units and preparation words; the catalog carries bare names. This strips the
 *  noise and matches the longest catalog name or alias that appears as whole words in the line, so the whole
 *  ingredient list of every stored dish becomes usable for matching (main 2026-12-03). Deterministic, no AI. */
import { CATALOG } from './taxonomy';
import { normalizeText } from './normalize';

/** Quantity, measure and preparation words that carry no identity: removed before matching. */
const NOISE = new Set([
  'نص', 'ربع', 'كوب', 'كوبان', 'كوبين', 'اكواب', 'كيلو', 'كيلوجرام', 'كيلوجرامات', 'جرام', 'جرامات', 'جم',
  'مل', 'مللي', 'لتر', 'معلقه', 'ملعقه', 'ملاعق', 'فص', 'فصوص', 'رشه', 'حزمه', 'حبه', 'حبات', 'علبه', 'علب',
  'كيس', 'اكياس', 'كميه', 'حسب', 'الرغبه', 'تقريبا', 'الي', 'او', 'مع', 'علي', 'في', 'من', 'بدون',
  'صغير', 'صغيره', 'متوسط', 'متوسطه', 'كبير', 'كبيره', 'طازج', 'طازجه', 'مفروم', 'مفرومه', 'مبشور', 'مبشوره',
  'مطحون', 'مطحونه', 'مقطع', 'مقطعه', 'مكعبات', 'شرايح', 'مكعبه', 'شريحه', 'ناعم', 'ناعمه', 'مصفاه', 'مغسول',
  'للصلصه', 'للتزيين', 'للوجه', 'للدهن', 'للقلي', 'اختياري', 'مجفف', 'مجففه', 'مسحوق', 'بودره', 'سائل', 'سائله',
]);
const clean = (s: string): string => s.replace(/[\d\u0660-\u0669]+/g, ' ').replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

interface Name { id: string; words: string[]; len: number }
/** Everyday spellings the catalog does not list: plurals and the dropped alef («رز» for «أرز», «بيضات» for «بيض»). */
const variant = (w: string): string => {
  let v = w;
  if (v.length > 3 && (v.endsWith('ات') || v.endsWith('ين') || v.endsWith('ون'))) v = v.slice(0, -2);
  else if (v.length > 3 && v.endsWith('ه')) v = v.slice(0, -1);
  if (v.length > 3 && v.startsWith('ا')) v = v.slice(1);
  return v;
};
const NAMES: Name[] = (() => {
  const out: Name[] = [];
  const seen = new Set<string>();
  for (const c of CATALOG) {
    for (const raw of [c.nameAr, ...c.aliases]) for (const form of [raw, variant(normalizeText(raw))]) {
      const n = clean(normalizeText(form));
      if (!n || n.length < 3) continue;
      const key = `${c.id}|${n}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id: c.id, words: n.split(' '), len: n.length });
    }
  }
  // longest names first: «لحمه مفرومه» wins over «لحمه», «زيت زيتون» over «زيت»
  return out.sort((a, b) => b.len - a.len);
})();

const contains = (hay: string[], needle: string[]): boolean => {
  for (let i = 0; i + needle.length <= hay.length; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
};

/** The catalog id for one written ingredient line, or null when the line names nothing in the catalog. */
export function resolveIngredientId(line: string): string | null {
  const raw = normalizeText(line);
  if (!raw) return null;
  const kept = clean(raw).split(' ').filter((w) => w.length > 1 && !NOISE.has(w));
  if (!kept.length) return null;
  for (const name of NAMES) if (contains(kept, name.words)) return name.id;
  // second pass over the everyday spellings, only when the literal words found nothing
  const loose = kept.map(variant);
  for (const name of NAMES) if (contains(loose, name.words)) return name.id;
  return null;
}
