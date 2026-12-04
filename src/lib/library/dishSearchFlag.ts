/** Dish-by-name search on Home (main 2026-12-03). Default off; a build turns it on with VITE_DISH_SEARCH=1 (and needs UX2). */
export const DISH_SEARCH = import.meta.env.VITE_DISH_SEARCH === '1';
/** «خلّي سندس تعملها» on a search miss. Needs the server flag DISH_AI_ENABLED=1 as well; default off. */
export const DISH_AI = import.meta.env.VITE_DISH_AI === '1';
