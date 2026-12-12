// R3 coreIds audit (auditor 2026-12-04, owner calls via main the same day): every ingredient flagged core in a dish file
// must have its catalog id listed in that dish's coreIds, so a dish is never served to someone who lacks a core item.
// Three mismatches are deliberately left, and this test pins them so a fourth cannot slip in unnoticed:
//   mt-026 tilapia  - coreIds carries fish on purpose; a fish recipe must not be pinned to one fish.
//   wd-049 carrot   - the dish needs custom:pickled_carrot, and plain carrot would be the loose version.
//   eg-070 onion    - onion is one of the two staples the owner has not ruled on; the question stays open, the data stays put.
// Lemon and sugar were the opposite problem: they were flagged core in ten dishes, and requiring a squeeze of lemon would
// hide a salad from someone who has everything else, so they are un-cored and must stay that way.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { CATALOG } from '@/lib/ingredients/taxonomy';
import { normalizeText, stripArticle } from '@/lib/ingredients/normalize';

const dir = 'public/library/dish';
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));

const byName = new Map<string, string>();
for (const c of CATALOG) {
  byName.set(normalizeText(c.nameAr), c.id);
  for (const a of c.aliases) byName.set(normalizeText(a), c.id);
}
/** Strict: exact name or alias only. Substring guessing mapped «لحمة» to beef in a lamb dish and produced nonsense. */
const idOf = (name: string): string | undefined => {
  const n = normalizeText(name);
  if (byName.has(n)) return byName.get(n);
  const s = normalizeText(stripArticle(name));
  return byName.get(s);
};

describe('R3: coreIds cover the core ingredients', () => {
  it('only the deliberate mismatches remain (onion/tomato are assumed, see below)', () => {
    const bad: string[] = [];
    for (const d of files) {
      // 2026-12-12 (Ibrahim via main): a side is never matched, so it has no index coreIds to compare against.
      if ((d as { kind?: string }).kind === 'side') continue;
      const core = (d.recipe.ingredients as { name: string; core?: boolean; ingredientType?: string }[])
        .filter((i) => i.core === true && i.ingredientType !== 'pantry');
      const ids = new Set(core.map((i) => idOf(i.name)).filter((x): x is string => !!x));
      // owner via main 2026-12-04 13:25: onion and tomato are assumed present, so they leave coreIds unless the name has them or they are the base
      // 2026-12-12 (Ibrahim via main): «لحمة ضاني» is treated as «لحمة», so a recipe line that says lamb is covered by the
      // beef id in coreIds. Nothing else is mapped.
      for (const id of ids) if (!(d.coreIds ?? []).includes(id) && !(id === 'onion' || id === 'tomato') && !(id === 'lamb' && (d.coreIds ?? []).includes('beef'))) bad.push(`${d.id}:${id}`);
    }
    // 2026-12-11: wd-049 (بان مي دجاج) is off the list - its essentials name carrot, so carrot went into its coreIds.
    expect(bad.sort()).toEqual(['mt-026:tilapia']);
  });

  it('lemon and sugar are never core, and the substantive ids are in place', () => {
    for (const d of files) {
      for (const i of d.recipe.ingredients as { name: string; core?: boolean }[]) {
        const id = idOf(i.name);
        // the onion/tomato rule applies to lemon too (owner via main 2026-12-04): assumed present by default, but a
        // dish whose NAME says ليمون is nothing without it - «ليمون مخلل» blocks on lemons and hides when he has none.
        const named = /ليمون|لمون/.test(d.name);
        // REPLAY NOTE (owner via main 2026-12-04 12:46-12:48): lemon is assumed, never core, in ar-029, lt-005, tb-116, wd-019, wd-056; hm-007/027/033/034 keep production's data.
        if (id === 'lemon' && named && !['ar-029', 'lt-005', 'tb-116', 'wd-019', 'wd-056', 'hm-007', 'hm-027', 'hm-033', 'hm-034'].includes(d.id)) { expect(i.core === true, `${d.id} ${i.name}`).toBe(true); continue; }
        if (id === 'lemon' || id === 'sugar') expect(i.core === true, `${d.id} ${i.name}`).toBe(false);
      }
    }
    const has = (id: string, core: string) => files.find((d) => d.id === id)!.coreIds.includes(core);
    expect(has('mt-001', 'okra')).toBe(true);
    expect(has('mt-073', 'couscous')).toBe(true);
    expect(has('mt-090', 'mushroom')).toBe(true);
    expect(has('wd-003', 'mozzarella')).toBe(true);
    expect(has('wd-003', 'paprika')).toBe(true);
    expect(has('wd-005', 'butter')).toBe(true);
    expect(has('wd-005', 'flour')).toBe(true);
    expect(has('hm-019', 'butter')).toBe(true);
  });
});
