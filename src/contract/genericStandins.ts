/** Ibrahim 2026-12-11 (via main, confirmed «صح كده، صح»): the fridge carries ONE forgiving fish item, «سمك». Picking it
 *  satisfies every fish dish, the generic `fish` group and the named ones alike - he wants "I have fish" instead of a long
 *  list. Shrimp and tuna stay separate ids because people do not think of them as سمك. Typing a named fish (بوري، سلمون)
 *  still resolves to its own id, and a shrimp dish still needs shrimp.
 *  Data only: adding a fish is a line here, never a code change. */
export const GENERIC_STANDINS: Readonly<Record<string, readonly string[]>> = {
  fish: ['tilapia', 'mullet', 'mackerel', 'salmon', 'squid', 'fesikh'],
};
