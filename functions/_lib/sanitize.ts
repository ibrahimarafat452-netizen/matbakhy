// Input string sanitisation, mirroring the taxonomy's custom-ingredient rules:
// letters (any script), marks, digits, spaces, apostrophe and hyphen only; collapse whitespace; hard cap.
export function sanitizeName(input: unknown, max = 40): string {
  return String(input ?? '')
    .replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Sanitise every free-text field of a parsed request in place-safe fashion (returns a new object). */
export function sanitizeRequest<T extends { ingredients: { name: string; id?: string }[]; pantryIngredients: string[]; excludedRecipeNames: string[] }>(req: T): T {
  return {
    ...req,
    ingredients: req.ingredients.map((i) => ({ ...i, name: sanitizeName(i.name), ...(i.id !== undefined ? { id: sanitizeName(i.id, 60) } : {}) })),
    pantryIngredients: req.pantryIngredients.map((p) => sanitizeName(p)),
    excludedRecipeNames: req.excludedRecipeNames.map((n) => sanitizeName(n, 80)),
  };
}
