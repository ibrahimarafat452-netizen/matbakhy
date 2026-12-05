/** Single place to swap the mascot: change the files/sizes/text here (or replace the images in public/art/mascot/girl). */
export type MascotPose =
  | 'idle' | 'wave' | 'happy' | 'celebrate' | 'thumbsup' | 'cooking' | 'tasting'
  | 'thinking' | 'surprised' | 'sneeze' | 'sad' | 'point' | 'spoon';
export const MASCOT = {
  src: {
    idle: '/art/mascot/girl/idle.webp', wave: '/art/mascot/girl/wave.webp', happy: '/art/mascot/girl/happy.webp',
    celebrate: '/art/mascot/girl/celebrate.webp', thumbsup: '/art/mascot/girl/thumbsup.webp', cooking: '/art/mascot/girl/cooking.webp',
    tasting: '/art/mascot/girl/tasting.webp', thinking: '/art/mascot/girl/thinking.webp', surprised: '/art/mascot/girl/surprised.webp',
    sneeze: '/art/mascot/girl/sneeze.webp', sad: '/art/mascot/girl/sad.webp', point: '/art/mascot/girl/point.webp', spoon: '/art/mascot/girl/spoon.webp',
  } as Record<MascotPose, string>,
  ratio: 800 / 700, // height / width of the source art
  /** Designer's text (neutral wording; shorter alternative: «قول عندك إيه... وأنا أتصرّف!»). Kept here, not in ar.ts (developer-owned); move it when merging. */
  hello: 'أهلاً! أنا سندس، قول لي عندك إيه في التلاجة وهنطبخ أحلى أكلة',
  bubbleMs: 4500,
};

/** When the mascot shows up. Everything tunable here (or at runtime with setMascotMoments). One appearance at a time (queue); a tap hides it.
    delayMs: wait before appearing. stayMs: how long it stays (0 = until the screen changes or a tap). once: only once per page load.
    place: 'floating' = fixed near the bottom end (above the counter bar), 'inline' = positioned by the caller. text: optional bubble. */
export type MascotMomentName = 'welcome' | 'waiting' | 'success' | 'error' | 'cookStep' | 'cookDone' | 'tip' | 'step1' | 'step2' | 'step3' | 'step4' | 'recipeTip';
export interface MascotMoment { pose: MascotPose; delayMs: number; stayMs: number; once: boolean; width: number; widthSm?: number; place: 'floating' | 'inline'; text?: string; bubble?: 'above' | 'below' | 'side' | 'start' }
export const MOMENTS: Record<MascotMomentName, MascotMoment> = {
  welcome: { pose: 'wave', delayMs: 700, stayMs: 4500, once: true, width: 132, place: 'inline' }, // its bubble is MascotBubble in the header gap
  waiting: { pose: 'spoon', delayMs: 600, stayMs: 0, once: false, width: 96, place: 'inline', text: 'ثواني بس... بحط التوابل!', bubble: 'side' },
  success: { pose: 'celebrate', delayMs: 500, stayMs: 3500, once: false, width: 120, place: 'floating', text: 'اتفضل! جاهزين', bubble: 'side' },
  error: { pose: 'sad', delayMs: 400, stayMs: 0, once: false, width: 115, place: 'inline' }, // inline above the title (the title already says it); a floating spot at 170px lands on the retry button
  cookStep: { pose: 'point', delayMs: 500, stayMs: 0, once: false, width: 132, widthSm: 72, place: 'inline', bubble: 'below' }, // main 2026-12-05: it stays until tapped or the step changes; a 4s life made the art row look empty and QA saw no mascot at 390
  tip: { pose: 'wave', delayMs: 1200, stayMs: 4500, once: true, width: 132, place: 'inline', text: 'نصيحة: اختار المكونات اللي عندك وهنظبط لك الوصفة على قدها', bubble: 'side' },
  step1: { pose: 'wave', delayMs: 900, stayMs: 4500, once: true, width: 67, place: 'inline', text: 'اختار الوجبة اللي نفسك فيها', bubble: 'side' },
  step2: { pose: 'point', delayMs: 400, stayMs: 4500, once: true, width: 67, place: 'inline', text: 'دوس على اللي موجود في التلاجة', bubble: 'side' },
  step3: { pose: 'point', delayMs: 400, stayMs: 4500, once: true, width: 67, place: 'inline', text: 'قول لي هتطبخ لكام واحد', bubble: 'side' },
  step4: { pose: 'point', delayMs: 400, stayMs: 4500, once: true, width: 67, place: 'inline', text: 'لو عايزها صحي أو سريعة، دوس هنا', bubble: 'side' },
  recipeTip: { pose: 'wave', delayMs: 700, stayMs: 2800, once: false, width: 86, place: 'inline', bubble: 'side' }, // text comes from the recipe; mascot sits at the left, bubble to its right
  cookDone: { pose: 'celebrate', delayMs: 400, stayMs: 0, once: false, width: 132, place: 'inline' },
};
export const MASCOT_FLAGS = { enabled: true };
export function setMascotMoments(p: Partial<Record<MascotMomentName, Partial<MascotMoment>>> & { enabled?: boolean }) {
  if (p.enabled !== undefined) MASCOT_FLAGS.enabled = p.enabled;
  (Object.keys(MOMENTS) as MascotMomentName[]).forEach((k) => { if (p[k]) Object.assign(MOMENTS[k], p[k]); });
}
