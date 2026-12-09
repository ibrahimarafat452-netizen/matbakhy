/** The health classification of a dish, as the reviewed data says it (src/data/health.json, built by
 *  scripts/build-health-data.py from the workbook). main 2026-12-08 (Ibrahim, via main): the app never invents a verdict
 *  and never rewrites a condition - the words shown are the reviewed words, one for one.
 *
 *  Where each condition is read (the shape agreed with Ibrahim):
 *   - the card: «بشروط» and nothing else - no count, no detail;
 *   - the dish sheet: every condition, written out;
 *   - a quantity/serving condition (الرز: نصف الكمية, المخلل: ملعقتين): next to the ingredient it names;
 *   - a method condition (اعمله في الفرن, شيل جلد الفراخ): above the cooking steps. */
import healthData from '../../../data/health.json';

export type HealthVerdict = 'healthy' | 'conditional' | 'unhealthy';
export type ConditionPlace = 'qty' | 'method' | 'other';
export type Condition = { code: string; text: string; place: ConditionPlace };

type DishEntry = { v: HealthVerdict; c?: string[]; t?: string[] };
const DATA = healthData as unknown as {
  codes: Record<string, { place: ConditionPlace; example: string; meaning: string }>;
  dishes: Record<string, DishEntry>;
};

/** The verdict and conditions of one dish, or null when the data does not know it (nothing is invented). */
export function healthOf(id: string | undefined): { verdict: HealthVerdict; conditions: Condition[] } | null {
  if (!id) return null;
  const entry = DATA.dishes[id];
  if (!entry) return null;
  const codes = entry.c ?? [];
  const texts = entry.t ?? [];
  return {
    verdict: entry.v,
    conditions: codes.map((code, i) => ({ code, text: texts[i] ?? '', place: DATA.codes[code]?.place ?? 'other' })),
  };
}

/** The one word the card carries. Only «بشروط» is shown - a healthy dish shows nothing, and an unhealthy one is hidden
 *  by the filter rather than labelled. */
export function conditionBadge(id: string | undefined): 'بشروط' | null {
  return healthOf(id)?.verdict === 'conditional' ? 'بشروط' : null;
}

export function conditionsOf(id: string | undefined): Condition[] {
  return healthOf(id)?.conditions ?? [];
}

/** Method conditions, read above the cooking steps. */
export function methodConditions(id: string | undefined): Condition[] {
  return conditionsOf(id).filter((c) => c.place === 'method');
}

/** Quantity/serving conditions that could not be tied to one ingredient line: they sit above the ingredients. */
export function unplacedConditions(id: string | undefined): Condition[] {
  return conditionsOf(id).filter((c) => c.place === 'other');
}

/** Arabic matching that is good enough for a label and an ingredient name: unify the alef forms, drop a leading «ال»,
 *  collapse spaces. «الرز: نصف الكمية» has to find «أرز مسلوق» and «ملح». */
const norm = (s: string): string => s.replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim();

export const conditionLabel = (text: string): string => norm((text.split(':')[0] ?? '').trim()).replace(/^ال/, '');

/** The conditions that belong on one ingredient line: a quantity condition whose label names this ingredient. */
export function conditionsForIngredient(id: string | undefined, ingredientName: string): Condition[] {
  const name = norm(ingredientName).replace(/^ال/, '');
  if (!name) return [];
  return conditionsOf(id).filter((c) => {
    if (c.place !== 'qty') return false;
    const label = conditionLabel(c.text);
    if (!label) return false;
    if (name.includes(label)) return true;
    const first = label.split(' ')[0] ?? '';
    return first.length > 1 && name.includes(first);
  });
}

/** What the sheet lists under the dish: every condition, in the reviewed order, each shown once. A quantity condition
 *  that found its ingredient line is not repeated in the list above it. */
export function conditionsForSheet(id: string | undefined, ingredientNames: string[]): Condition[] {
  const all = conditionsOf(id);
  return all.filter((c) => {
    if (c.place !== 'qty') return true;
    const label = conditionLabel(c.text);
    if (!label) return true;
    return !ingredientNames.some((n) => {
      const name = norm(n).replace(/^ال/, '');
      const first = label.split(' ')[0] ?? '';
      return name.includes(label) || (first.length > 1 && name.includes(first));
    });
  });
}

/** The health filter: «مش صحي» does not show while it is on; «بشروط» stays, with its word on the card. */
export const healthyEnough = (id: string | undefined): boolean => healthOf(id)?.verdict !== 'unhealthy';

/** What the stove is allowed to serve: with the healthy chip on, a dish the reviewed classification calls «مش صحي» is
 *  not shown at all - no word, no label, it is simply gone. «بشروط» stays and keeps its word. A dish the data does not
 *  know is never hidden. */
export function stoveVisible<T extends { id: string }>(list: T[], healthyOn: boolean): T[] {
  return healthyOn ? list.filter((r) => healthyEnough(r.id)) : list;
}
