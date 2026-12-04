import tips from '../dailyTip/tips.json';
/** The library carries no dish-specific tips (0 of 247 dishes). Until it does, a dish shows one of the general kitchen-practice tips
 *  (picked by the dish id, so it stays the same for the same dish). Only tips that suit any dish are in the pool. */
// only tips that fit any dish: nothing that names an ingredient or a technique that belongs to one (no «بصل»,
// no «صلصة», no herb crushing) - a grilled chicken must not read a tip about frying onions
const GENERAL = [18, 20, 22, 23, 24, 25, 30, 31];
export function dishTip(r: { id?: string; tips: string[] }): string {
  const own = r.tips[0];
  if (own && own.length <= 160) return own;
  const id = r.id ?? '';
  let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (tips as { text: string }[])[GENERAL[h % GENERAL.length]!]?.text ?? '';
}

/** The dish's OWN tip, or '' when it has none. Unlike dishTip() this never falls back to a general tip: the cook
 *  screen card shows a tip only when it is about this dish (main 2026-12-04). */
export function ownTip(r: { tips: string[] }): string {
  const t = (r.tips[0] ?? '').trim();
  return t;
}
