import lib from '../../../data/dish-library.json';

/** Loaded on demand through loadLibrary() (library.ts) so the JSON stays out of the first paint. The developer's local dish library (names + main ingredients only; local, no requests, no quota). Used by «فاجئني» and the recipe detail screen. */
export interface LibDish { id: string; name: string; dishType: string; mealType: string; mainIngredients: string[] }
export const DISHES = (lib as { dishes: LibDish[] }).dishes;
