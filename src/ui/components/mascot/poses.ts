/** The kitchen guide: سندس, the artist's character. One pose per situation, never all at once.
 *  Her name lives here so a rename is one line. Files: public/art/mascot/girl/<pose>.webp (700x800 @2x). */
export const MASCOT_NAME = 'سندس';

export type Pose =
  | 'idle' | 'wave' | 'happy' | 'celebrate' | 'thumbsup' | 'cooking' | 'tasting'
  | 'thinking' | 'surprised' | 'sneeze' | 'sad' | 'point' | 'spoon';

export const POSE_SRC: Record<Pose, string> = {
  idle: '/art/mascot/girl/idle.webp',
  wave: '/art/mascot/girl/wave.webp',
  happy: '/art/mascot/girl/happy.webp',
  celebrate: '/art/mascot/girl/celebrate.webp',
  thumbsup: '/art/mascot/girl/thumbsup.webp',
  cooking: '/art/mascot/girl/cooking.webp',
  tasting: '/art/mascot/girl/tasting.webp',
  thinking: '/art/mascot/girl/thinking.webp',
  surprised: '/art/mascot/girl/surprised.webp',
  sneeze: '/art/mascot/girl/sneeze.webp',
  sad: '/art/mascot/girl/sad.webp',
  point: '/art/mascot/girl/point.webp',
  spoon: '/art/mascot/girl/spoon.webp',
};

/** Height / width of the source art (700x800 @2x). */
export const POSE_RATIO = 800 / 700;

/** Where each pose belongs. Anything not listed here uses `idle`. */
export const POSE_BY_STATE = {
  splash: 'wave',
  welcome: 'wave',
  generating: 'thinking',
  searching: 'thinking',
  finished: 'celebrate',
  stove: 'cooking',
  steps: 'cooking',
  empty: 'idle',
  noResults: 'sad',
  error: 'sad',
  surprise: 'surprised',
  saved: 'happy',
  done: 'celebrate',
  rating: 'thumbsup',
  tip: 'point',
  timer: 'spoon',
  spices: 'sneeze',
} as const satisfies Record<string, Pose>;
