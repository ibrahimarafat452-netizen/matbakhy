/** «فاجئني» gacha moment (designer spec 2026-12-02, design authority Khaled via main 8:04):
 *  ON only in builds with VITE_FAGENY=1 (staging). Production stays dark until the owner's phone verdict. */
export const FAGENY = import.meta.env.VITE_FAGENY === '1';
