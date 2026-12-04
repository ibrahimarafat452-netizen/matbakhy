import { CATALOG } from '../../mock/ingredients';

/** Catalog entry for an Arabic ingredient name (for its photo), or undefined: the circle then shows the tinted initial. */
export const catalogByName = (n: string) => CATALOG.find((c) => c.nameAr === n);
