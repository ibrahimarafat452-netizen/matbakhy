/** State rules for the journey (owner 2026-12-02, via main):
 *  1. Going back inside the journey (results > ingredients > board) keeps everything.
 *  2. Arriving on the home screen is a full refresh: picks, results and the meal choice are cleared.
 *  3. Changing the meal is a new context: the results and the shown-names list are dropped (the picks stay), so new dishes are made for that meal. */
export const homeReset = () => ({ selection: [], lastSelection: [], results: [], shownNames: [], round: 0, genError: null, softError: null, prefs: { healthy: false, quick: false, economy: false } });
export const prefsReset = () => ({ prefs: { healthy: false, quick: false, economy: false } });
export const mealChangeReset = () => ({ results: [], shownNames: [], round: 0, genError: null, softError: null });
/** home arrival from the "change meal" chip keeps the picks (it is a meal change, rule 3), and so does coming back from the
 *  results/stove: a cook who walks back to the kitchen to look at her fridge keeps what she picked (Ibrahim via main
 *  2026-12-14, superseding rule 2 for that path only). Any other arrival is still a full refresh. */
export const homeArrivalResets = (state: { stage?: string } | null): boolean => state?.stage !== 'board' && state?.stage !== 'results';
