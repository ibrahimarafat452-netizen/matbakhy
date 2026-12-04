/** Rating screen (designer spec 2026-12-02, relayed by the lead; notes path approved by main 8:10):
 *  ON only in builds with VITE_RATING=1 (staging via deploy-staging.sh).
 *  Production stays dark until the owner judges it on his phone. */
export const RATING_SCREEN = import.meta.env.VITE_RATING === '1';
