/** «نور الضهر» opening scene: ON only in builds with VITE_OPENING_SCENE=1 (staging via deploy-staging.sh).
    Production stays off until the owner judges the live scene on his phone and approves (main, 2026-12-02). */
export const OPENING_SCENE = import.meta.env.VITE_OPENING_SCENE === '1';
