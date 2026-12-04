# Contract changelog

## 1.2.0 (2026-12-03)
- Taxonomy snapshot (catalog v6.4), additive for consumers: `labneh` (dairy, main) added to the snapshot (it was already main in src/lib/ingredients/taxonomy.ts); `okra` and `shrimp` change role typing -> main, so they become selectable fridge tiles with drawn art (public/art/ing/ing-okra|shrimp|labneh.webp). No ids removed or renamed, schemas unchanged. Garlic stays pantry.

## 1.1.0 (2026-12-01)
- RATE_LIMITED errors carry `error.reason`: DEVICE_DAILY | IP_DAILY | GLOBAL_DAILY | BURST.
- New error code CHALLENGE_REQUIRED (403): the Turnstile/human check failed or is missing; the client should re-run the check and retry, not treat it as a bad request.
- New storage.ts: SavedRecipe (full recipe + savedAt), HistoryEntry, UserPrefs, STORAGE_VERSION.
- Responses carry no image field: the UI picks from at least 3 local images per dishType by a stable hash of the recipe name; ingredient-to-image maps key on taxonomy ids.
- Request ingredients accept an optional `id` (taxonomy id); a known id wins over `name` (name stays for display and custom ingredients). `matchedIngredients` in responses is now taxonomy ids (was Arabic names).

## 1.0.0 (2026-12-01)
- Initial v1: Recipe/AiRecipe, GenerateRequest/Response, QuotaInfo, ApiError + ERROR_CODES,
  DishType/Unit/MealType enums, taxonomy snapshot (56 ingredients: id, nameAr, category, role).
