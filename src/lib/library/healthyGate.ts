/** Owner rule (Ibrahim, via main 2026-12-08): صحي is open, and what it filters on is the reviewed classification
 *  (src/data/health.json: 640 dishes, 181 healthy / 388 conditional / 71 unhealthy, 21 condition codes), never the old
 *  tag numbers. The switch stays one line so it can still be closed in one place. With it on, the filter control shows on
 *  every screen that offers filters, and the «بشروط» word only shows while the filter itself is on. */
export const HEALTHY_UI = true;
