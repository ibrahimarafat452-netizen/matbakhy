/** Ibrahim 2026-12-11 (via main, confirmed «صح كده، صح»): the fridge carries ONE forgiving fish item, «سمك». Picking it
 *  satisfies every fish dish, the generic `fish` group and the named ones alike - he wants "I have fish" instead of a long
 *  list. Shrimp and tuna stay separate ids because people do not think of them as سمك. Typing a named fish (بوري، سلمون)
 *  still resolves to its own id, and a shrimp dish still needs shrimp.
 *  Data only: adding a fish is a line here, never a code change. */
export const GENERIC_STANDINS: Readonly<Record<string, readonly string[]>> = {
  fish: ['tilapia', 'mullet', 'mackerel', 'salmon', 'squid', 'fesikh'],
};

/** Ibrahim 2026-12-12 (via main): the other direction. A NAMED fish the cook has counts as سمك too, so بوري، بلطي، رنجة،
 *  ماكريل، سلمون، سبيط open the general fish dishes, and tuna and shrimp count as fish as well (they stay their own fridge
 *  picks). Without this, a dish whose group is the fish family asked for the literal id `fish` on top of the group.
 *  Data only: adding a fish is a line here. */
export const FISH_IDS: readonly string[] = ['fish', 'tilapia', 'mullet', 'mackerel', 'salmon', 'squid', 'renga', 'tuna', 'shrimp', 'fesikh'];
