/** Cooking time helpers (UX2). The library steps carry no timer data, so a step gets a timer only when its own text states a duration. */
const AR_NUM: Record<string, number> = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(AR_NUM[d]));
/** seconds for a step that says how long to wait («سيبها 10 دقايق», «5-10 دقايق», «دقيقتين», «نص ساعة», «ساعة كاملة»), otherwise 0. Ranges take the longer end; with several durations the first one wins. */
export function stepSeconds(text: string): number {
  const t = digits(text);
  let best = 0;
  const take = (s: number) => { if (!best && s >= 30 && s <= 4 * 3600) best = s; }; // the first duration the step states is the one to time
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:[-–إلى]+\s*(\d+(?:[.,]\d+)?)\s*)?(دقيقة|دقايق|دقائق|ساعة|ساعات|ثانية|ثواني)/g)) {
    const a = parseFloat(m[1]!.replace(',', '.')), b = m[2] ? parseFloat(m[2].replace(',', '.')) : a, n = Math.max(a, b), u = m[3]!;
    take(u.startsWith('ساع') ? n * 3600 : u.startsWith('ثان') ? n : n * 60);
  }
  if (/دقيقتين|دقيقتان/.test(t)) take(120);
  if (/ساعتين/.test(t)) take(7200);
  if (/نص ساعة|نصف ساعة/.test(t)) take(1800);
  if (/ربع ساعة/.test(t)) take(900);
  if (/ساعة (?:كاملة|ونص)/.test(t) || /(?:لمدة|مدة|حوالي|سيبه|سيبها|اتركه|اتركها)\s+ساعة/.test(t)) take(3600);
  return best;
}
/** «حوالي 25 دقيقة» / «حوالي ساعة» / «حوالي ساعة وربع» */
export function timeLabel(min?: number): string {
  if (!min || min < 1) return '';
  const m = Math.round(min / 5) * 5 || 5;
  const ar = (n: number): string => n.toLocaleString('ar-EG'); // main 2026-12-05: Arabic-Indic digits, like the rest of the app
  // one word for the unit, Egyptian all the way (Ibrahim via main 2026-12-08): «١٠ دقايق» and «٢٠ دقايق», never
  // «١٠ دقايق» beside «٢٠ دقيقة» on the same line. Two keeps its dual «دقيقتين», which is the only other form spoken.
  const mins = (n: number): string => (n === 2 ? 'دقيقتين' : n === 1 ? 'دقيقة' : `${ar(n)} دقايق`);
  if (m < 60) return `حوالي ${mins(m)}`;
  const h = Math.floor(m / 60), r = m % 60;
  const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? `${ar(h)} ساعات` : `${ar(h)} ساعة`; // ١١ ساعة، ١٢ ساعة
  return `حوالي ${hs}${r === 0 ? '' : r === 30 ? ' ونص' : r === 15 ? (h === 1 ? ' وربع' : ' وربع') : ` و${mins(r)}`}`;
}
/** shrink a photo to a small jpeg data URL so it fits in local storage */
export async function shrinkPhoto(file: File, max = 480): Promise<string> {
  let src: CanvasImageSource, w: number, h: number, cleanup: () => void;
  try { const bm = await createImageBitmap(file); src = bm; w = bm.width; h = bm.height; cleanup = () => bm.close(); }
  catch {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url; });
    src = img; w = img.naturalWidth || img.width; h = img.naturalHeight || img.height; cleanup = () => URL.revokeObjectURL(url);
  }
  try {
    if (!w || !h) throw new Error('empty');
    const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d'); if (!x) throw new Error('canvas');
    x.drawImage(src, 0, 0, c.width, c.height);
    const out = c.toDataURL('image/jpeg', 0.72);
    if (!out.startsWith('data:image/jpeg') || out.length < 200) throw new Error('encode');
    return out;
  } finally { cleanup(); }
}

/** What a dish takes, read from its own numbers: active = prep + cook, and every wait the steps carry.
 *  Ibrahim, via main 2026-12-06: the old version guessed the wait from a regex over the step text and printed
 *  «راحة ساعة» on dishes that had no rest at all. Nothing here reads the text. */
type TimeRecipe = { prepTimeMinutes?: number; cookTimeMinutes?: number; waitMinutes?: number; buyReady?: boolean; steps: { waitMinutes?: number; waitType?: string }[] };
/** what the cook stands over the pot for */
export const activeMinutes = (r: TimeRecipe) => (r.prepTimeMinutes ?? 0) + (r.cookTimeMinutes ?? 0);
/** Ibrahim via main 2026-12-07: every time a cook reads is a multiple of five - no ١١, no ١٣, no ١٧ - and the total is the
 *  sum of the ROUNDED parts, so the card's one number and the dish page's detail can never disagree. The raw data keeps its
 *  own numbers (tags, the quick rule and the library tests read activeMinutes). */
export const round5 = (n?: number): number => (n && n > 0 ? Math.max(5, Math.round(n / 5) * 5) : 0);
export const prepShown = (r: TimeRecipe) => round5(r.prepTimeMinutes);
export const cookShown = (r: TimeRecipe) => round5(r.cookTimeMinutes);
export const activeShown = (r: TimeRecipe) => prepShown(r) + cookShown(r);
/** one line per wait type, summed from the steps that carry it - the dish total is that sum */
export function waitLines(r: TimeRecipe): { type: string; minutes: number }[] {
  // buyReady (Ibrahim via main 2026-12-08): طعمية and فلافل are bought ready, so no «+ نقع ١٢ ساعة» badge and no wait in the
  // total - the soak still shows in the steps, where the cook reads it if they make it from scratch.
  if (r.buyReady) return [];
  const by = new Map<string, number>();
  for (const s of r.steps) if (s.waitMinutes && s.waitType) by.set(s.waitType, (by.get(s.waitType) ?? 0) + s.waitMinutes);
  return [...by].map(([type, minutes]) => ({ type, minutes }));
}
export const waitTotal = (r: TimeRecipe) => waitLines(r).reduce((a, w) => a + w.minutes, 0);
/** the whole time the dish takes from the cook's day */
export const totalWithWait = (r: TimeRecipe) => activeMinutes(r) + waitTotal(r);
const bare = (m: number) => timeLabel(m).replace('حوالي ', '');
/** «تحضير ٥ دقايق · طبخ ٥٥ دقيقة · تتبيل ساعة»: the dish page's detail, each line named by its activity, never «شغل» or
 *  «انتظار». The card shows the total alone (totalLine); both read the same rounded numbers. */
export function timeLines(r: TimeRecipe): string[] {
  const out: string[] = [];
  const prep = prepShown(r), cook = cookShown(r);
  if (prep) out.push(`تحضير ${bare(prep)}`);
  if (cook) out.push(`طبخ ${bare(cook)}`);
  for (const w of waitLines(r)) out.push(`${w.type} ${bare(round5(w.minutes))}`);
  return out;
}
/** the one number: prep + cook, each rounded to five first, so it equals the sum of the parts beside it */
export const totalLine = (r: TimeRecipe): string => {
  const a = activeShown(r);
  return a ? `الإجمالي ${bare(a)}` : '';
};
/** the small badge under the card's number: «+ تتبيل ساعة», and nothing at all when the dish has no wait */
export function waitBadge(r: TimeRecipe): string {
  const w = waitLines(r);
  return w.length ? `+ ${w.map((x) => `${x.type} ${bare(round5(x.minutes))}`).join(' + ')}` : '';
}
/** shrink a photo to a small jpeg data URL so it fits in local storage */
