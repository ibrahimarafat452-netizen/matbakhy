/** State rules for the journey (owner 2026-12-02, via main):
 *  1. Going back inside the journey (results > ingredients > board) keeps everything.
 *  2. Arriving on the home screen is a full refresh: picks, results and the meal choice are cleared.
 *  3. Changing the meal is a new context: the results and the shown-names list are dropped (the picks stay), so new dishes are made for that meal. */
export const homeReset = () => ({ selection: [], lastSelection: [], results: [], shownNames: [], round: 0, genError: null, softError: null, prefs: { healthy: false, quick: false, economy: false } });
export const prefsReset = () => ({ prefs: { healthy: false, quick: false, economy: false } });
export const mealChangeReset = () => ({ results: [], shownNames: [], round: 0, genError: null, softError: null });
/** home arrival from the "change meal" chip keeps the picks (it is a meal change, rule 3), any other arrival refreshes */
export const homeArrivalResets = (state: { stage?: string } | null): boolean => state?.stage !== 'board';
