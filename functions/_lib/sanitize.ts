import { haramHit } from './enrich';

// Input string sanitisation, mirroring the taxonomy's custom-ingredient rules:
// letters (any script), marks, digits, spaces, apostrophe and hyphen only; collapse whitespace; hard cap.
export function sanitizeName(input: unknown, max = 40): string {
  return String(input ?? '')
    .replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Ingredient ids are keys, not prose: keep the taxonomy's id alphabet (lowercase latin, digits, _ : -) plus Arabic letters.
 *  The name sanitiser strips underscores, which turned minced_beef into mincedbeef and broke id matching (auditor H5). */
export function sanitizeId(input: unknown, max = 60): string {
  return String(input ?? '')
    .replace(/[^a-z0-9_:\-\u0600-\u06FF]/gi, '')
    .slice(0, max);
}

/** M2: a typed-in (custom) ingredient must be a plausible food name, not keyboard mash.
 *  Rules: at least two Arabic letters, no mixed Arabic+Latin text, no three-in-a-row repeats, at most 25 characters.
 *  Latin-only text never reaches here as custom: it either matched the catalog (or a near miss of it) or it is refused. */
export function customNameOk(name: string): boolean {
  const n = name.trim();
  if (n.length < 2 || n.length > 25) return false;
  if (/[A-Za-z]/.test(n)) return false;
  if (!/[\u0600-\u06FF]{2}/.test(n)) return false;
  if (/(.)\1{2,}/u.test(n)) return false;
  return true;
}

/** Sanitise every free-text field of a parsed request in place-safe fashion (returns a new object). */
export function sanitizeRequest<T extends { ingredients: { name: string; id?: string }[]; pantryIngredients: string[]; excludedRecipeNames: string[] }>(req: T): T {
  return {
    ...req,
    // Zero tolerance (owner rule): a typed-in ingredient that names a haram product is dropped before anything else
    // runs — never sent to a provider, never echoed back, never turned into a dish. Custom names reach the AI verbatim.
    ingredients: req.ingredients
      .map((i) => ({ ...i, name: sanitizeName(i.name), ...(i.id !== undefined ? { id: sanitizeId(i.id) } : {}) }))
      .filter((i) => {
        if (i.name && haramHit(i.name)) { console.warn(`ingredient dropped: haram term in custom name`); return false; }
        return true;
      }),
    pantryIngredients: req.pantryIngredients.map((p) => sanitizeName(p)),
    excludedRecipeNames: req.excludedRecipeNames.map((n) => sanitizeName(n, 80)),
  };
}
