/** The words in the meal-time cue. Curiosity only: no dish is named, no ingredient is promised, so the line
 *  stays true for a nearly empty fridge (main 2026-12-03, founder's call). Three levers per meal - an open
 *  question, a small tease, true meal-time pressure - and one is picked per fire, so the same meal does not
 *  repeat the same line twice in a row. The Arabic lives here; the worker stays dumb.
 */
import type { Cue, Meal } from './reminder';

export const TITLES: Record<Meal, string> = { breakfast: 'وقت الفطار', lunch: 'وقت الغداء', dinner: 'وقت العشاء' };

/** Three lines per meal, each a different lever: question, tease, pressure. */
export const CURIOSITY: Record<Meal, string[]> = {
  breakfast: [
    'إيه أول حاجة هتعملها في المطبخ النهارده؟',
    'فطارك ممكن يبقى أحلى بحاجة واحدة صغيرة. تخمّن؟',
    'الفطار لسه في وقته، والمطبخ مستني.',
  ],
  lunch: [
    'الغداء لسه محتاج قرار. تبدأ بإيه؟',
    'الغداء النهارده ممكن يطلع أسهل مما انت فاكر.',
    'الغداء في وقته دلوقتي. دقيقة وتقرر.',
  ],
  dinner: [
    'عشاك النهارده: تسخين حاجة، ولا حاجة تستاهل؟',
    'في حاجة سريعة ممكن تخلّي العشاء أحلى من إمبارح.',
    'قبل ما اليوم يخلص: العشاء لسه في وقته.',
  ],
};

/** The three variants for one meal. */
export function cuesFor(meal: Meal): Cue[] {
  return CURIOSITY[meal].map((body) => ({ title: TITLES[meal], body }));
}

/** Stable within a day, different from one day to the next: the same trick the worker uses. */
export function dayIndex(day: string, length: number): number {
  if (length <= 0) return 0;
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) % 100000;
  return h % length;
}

export function pickCue(cues: Cue[], day: string): Cue | null {
  if (!cues.length) return null;
  return cues[dayIndex(day, cues.length)] ?? null;
}
