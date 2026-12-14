/** The unified kitchen world (designer unified-world-spec, main 2026-12-02): the whole app is one living kitchen, the camera
 *  moves inside it.
 *  Default ON since 2026-12-14 (Ibrahim via main): the world IS the product, so a build that forgets the flag must not fall
 *  back to the old plain home. A plain `npm run build` once shipped that old home to production because VITE_WORLD was
 *  absent; the safe direction is on, and only an explicit VITE_WORLD=0 turns it off. */
export const worldOn = (v: string | undefined): boolean => v !== '0';
export const WORLD = worldOn(import.meta.env.VITE_WORLD);
/** paths that live inside the world (camera states); everything else stays a normal page */
export const WORLD_PATHS = /^\/(fridge|stove|fageny|daftar|loading)?$/;
/** UX pass 2 (owner's staging review, main 2026-12-02 6:46): visible settings gear, fridge picks kept while editing, pot touch targets,
 *  multi-dish results, immersive cooking, step voice. ON only in builds with VITE_UX2=1 (staging); production stays off. */
export const UX2 = import.meta.env.VITE_UX2 === '1';
