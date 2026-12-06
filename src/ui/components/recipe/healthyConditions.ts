/** One condition per dish, and it comes from one place only: healthyCondition in public/library/tags.json, the
 *  reviewed text. The app used to carry a second, hardcoded copy of these sentences; it drifted from the review -
 *  dishes showed words nobody reviewed, some showed nothing, and some invented a condition - so it is gone
 *  (main 2026-12-06, QA on production). If a dish has no reviewed condition, it shows none. */
export const conditionFor = (_id: string | undefined, fromData?: string | null): string | undefined => {
  const t = (fromData ?? '').trim();
  return t ? t : undefined;
};
