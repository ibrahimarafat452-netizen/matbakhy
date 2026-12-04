/** The unified kitchen world (designer unified-world-spec, main 2026-12-02): the whole app is one living kitchen, the camera
 *  moves inside it. ON only in builds with VITE_WORLD=1 (staging via deploy-staging.sh); production stays off until the owner is shown the finished version. */
export const WORLD = import.meta.env.VITE_WORLD === '1';
/** paths that live inside the world (camera states); everything else stays a normal page */
export const WORLD_PATHS = /^\/(fridge|stove|fageny|daftar|loading)?$/;
/** UX pass 2 (owner's staging review, main 2026-12-02 6:46): visible settings gear, fridge picks kept while editing, pot touch targets,
 *  multi-dish results, immersive cooking, step voice. ON only in builds with VITE_UX2=1 (staging); production stays off. */
export const UX2 = import.meta.env.VITE_UX2 === '1';
