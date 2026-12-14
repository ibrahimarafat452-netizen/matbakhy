/** The reviewed health verdict of a library dish, as data: src/data/health.json, built at build time from the
 *  classification workbook (v3, 2026-12-08). 640 dishes: 181 healthy / 388 conditional / 71 unhealthy, 21 condition codes.
 *
 *  Owner rule (Ibrahim, via main 2026-12-08): the filter is «صحي» in the filters, off by default. When it is on, «مش صحي»
 *  does not show, «بشروط» stays with its word, «صحي» stays. That rule has to mean the same thing on the server, on the
 *  phone and on the screen, so all three read the verdict from here - the old tag number in tags.json no longer decides
 *  health (scripts/apply-health-v3.mjs copies these verdicts into tags.json so the file on disk agrees, and
 *  tests/unit/health-v3.test.ts fails if the two ever drift).
 */
import healthData from '../../data/health.json' with { type: 'json' };

export type HealthVerdict = 'healthy' | 'conditional' | 'unhealthy';

type DishEntry = { v: HealthVerdict; c?: string[]; t?: string[] };
const DATA = healthData as unknown as {
  counts: Record<HealthVerdict, number>;
  codes: Record<string, { place: string; example: string; meaning: string }>;
  dishes: Record<string, DishEntry>;
};

export const HEALTH_DISHES: Readonly<Record<string, DishEntry>> = DATA.dishes;
export const HEALTH_CODES: Readonly<Record<string, { place: string; example: string; meaning: string }>> = DATA.codes;
export const HEALTH_COUNTS: Readonly<Record<HealthVerdict, number>> = DATA.counts;

/** The verdict for one dish id, or null when the data does not know it (a generated dish, never judged by proxy). */
export const healthVerdict = (id: string | undefined): HealthVerdict | null => (id ? HEALTH_DISHES[id]?.v ?? null : null);

/** Only «مش صحي» is filtered out. Everything else - healthy, conditional, and a dish the data does not know - stays. */
export const isUnhealthy = (id: string | undefined): boolean => healthVerdict(id) === 'unhealthy';

/** The `healthy` flag the preference filter reads, from the reviewed verdict. A dish the data does not know (a generated
 *  dish, a live intake id) is never hidden by the filter: it has no verdict to fail. */
export const healthyEnough = (id: string | undefined): boolean => healthVerdict(id) !== 'unhealthy';

/** The reviewed condition words of one dish, joined, or undefined when it has none. Written into tags.json so the served
 *  file carries the same words the app shows. */
export const healthConditionText = (id: string | undefined): string | undefined => {
  const t = (id ? HEALTH_DISHES[id]?.t ?? [] : []).filter((x) => !!x && !!x.trim());
  return t.length ? t.join(' | ') : undefined;
};
