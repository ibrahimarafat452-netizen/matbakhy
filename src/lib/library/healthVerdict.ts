/** The reviewed health verdict of a library dish, as data: src/data/health.json, built at build time by
 *  scripts/build-health-data.py from the workbook main sent (2026-12-08). 640 dishes: 181 healthy / 388 conditional /
 *  71 unhealthy, 21 condition codes.
 *
 *  main 2026-12-08 (Ibrahim): the filter is «صحي» in the filters sheet, off by default. When it is on, «مش صحي» does not
 *  show, «بشروط» stays with its word, «صحي» stays. That rule has to mean the same thing on the server, on the phone and on
 *  the screen, so all three read the verdict from here - the old tag number in tags.json no longer decides health. */
import healthData from '../../data/health.json';

export type HealthVerdict = 'healthy' | 'conditional' | 'unhealthy';

const DISHES = (healthData as unknown as { dishes: Record<string, { v: HealthVerdict }> }).dishes;

/** The verdict for one dish id, or null when the data does not know it (a generated dish, never judged by proxy). */
export const healthVerdict = (id: string | undefined): HealthVerdict | null => (id ? DISHES[id]?.v ?? null : null);

/** Only «مش صحي» is filtered out. Everything else - healthy, conditional, and a dish the data does not know - stays. */
export const isUnhealthy = (id: string | undefined): boolean => healthVerdict(id) === 'unhealthy';
