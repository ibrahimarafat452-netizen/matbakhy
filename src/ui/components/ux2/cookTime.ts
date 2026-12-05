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
  const mins = (n: number): string => (n >= 3 && n <= 10 ? `${ar(n)} دقايق` : `${ar(n)} دقيقة`); // ٥ دقايق, ١٠ دقايق, ١٥ دقيقة
  if (m < 60) return `حوالي ${mins(m)}`;
  const h = Math.floor(m / 60), r = m % 60;
  const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${ar(h)} ساعات`;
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

const REST = /(تتبيل|تتبّل|التلاجة|نقع|تنقع|تخمر|ترتاح|يرتاح|تتشرب|اسيبه|سيبه|سيبها)/;
/** «طبخ 45 دقيقة + تتبيل ساعتين»: waiting steps (marinate, soak, rise, rest) of an hour or more are split from the cooking time.
 *  When such a step gives no number, the total stays but is marked «شامل التتبيل», never a guessed split. */
export function timeInfo(r: { totalTimeMinutes?: number; steps: { instruction: string }[] }): string {
  const total = r.totalTimeMinutes ?? 0; if (!total) return '';
  let rest = 0, unnamed = false;
  for (const st of r.steps) {
    if (!REST.test(st.instruction)) continue;
    const sec = stepSeconds(st.instruction);
    if (sec >= 3600) rest += sec / 60; else if (!sec && /ساعات|كام ساعة|طول الليل|لبكرة/.test(st.instruction)) unnamed = true;
  }
  if (rest >= 60 && total - rest >= 5) return `طبخ ${timeLabel(total - rest).replace('حوالي ', '')} + راحة ${timeLabel(rest).replace('حوالي ', '')}`;
  // the stated total is shorter than the rest itself: it can only be the cooking time, the rest is on top
  if (rest >= 60 && rest > total) return `${timeLabel(total)} + راحة ${timeLabel(rest).replace('حوالي ', '')}`;
  if (unnamed && total >= 120) return `${timeLabel(total)} شامل التتبيل`;
  return timeLabel(total);
}
