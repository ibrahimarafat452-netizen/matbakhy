/** «دفتر شمشون» (designer spec daftar-spec, main 2026-12-02): ON only in builds with VITE_DAFTAR=1 (staging via
 *  deploy-staging.sh). Production stays off until the owner judges it on his phone. */
export const DAFTAR = import.meta.env.VITE_DAFTAR === '1';
