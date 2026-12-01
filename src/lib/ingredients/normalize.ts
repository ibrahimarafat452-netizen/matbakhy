// Arabic-aware text normalization used for search, alias matching and dedupe.
const TASHKEEL = /[\u064B-\u065F\u0670\u0640]/g; // harakat, superscript alef, tatweel
export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(TASHKEEL, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
/** Also try without the Arabic definite article ("الفراخ" -> "فراخ"). */
export function stripArticle(n: string): string {
  return n.length > 3 && n.startsWith('ال') ? n.slice(2) : n;
}
