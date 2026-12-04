/** The board choice is explicit: the store default meal is not a choice. Session-scoped, so a new visit asks again. */
const KEY = 'matbakhy:world:meal';
export const mealChosen = (): boolean => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
export const markMealChosen = (): void => { try { sessionStorage.setItem(KEY, '1'); } catch { /* private mode */ } };
export const clearMealChosen = (): void => { try { sessionStorage.removeItem(KEY); } catch { /* private mode */ } };
