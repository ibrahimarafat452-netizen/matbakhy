/** Stove scene (results + recipe sheet + cooking mode in one connected scene): ON only in builds with
 *  VITE_STOVE_SCENE=1 (staging via deploy-staging.sh). Part of the unified-kitchen world (designer spec
 *  stove-scene-spec 2026-12-02). Production stays off until the owner judges it on his phone. */
export const STOVE_SCENE = import.meta.env.VITE_STOVE_SCENE === '1';
