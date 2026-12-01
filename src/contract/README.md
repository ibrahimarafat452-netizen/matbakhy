# Loqma shared contract — v1

One folder, dependency-light: Zod 4 schemas + inferred TypeScript types for the generate API,
plus a snapshot of the ingredient taxonomy. No React, no Cloudflare, no app code. Everything
below marked "real" was produced by the actual handler + mock provider on 2026-12-01.

- `schema.ts` — enums (`UNITS`, `DISH_TYPES`, `MEAL_TYPES`, `ERROR_CODES`), `aiRecipeSchema` /
  `Recipe`, `generateRequestSchema` / `GenerateRequest`, `GenerateResponse`, `QuotaInfo`,
  `ApiError`, and `aiJsonSchema()` (the JSON Schema sent to providers).
- `taxonomy.ts` — 56 ingredients: `id`, `nameAr`, `category`, `role` (`main` | `secondary` | `pantry`).
- `index.ts` — barrel + `CONTRACT_VERSION`.
- `CHANGELOG.md` — every change, versioned.

Versioning rule: additive changes bump the minor (v1.1) with a CHANGELOG entry; breaking
changes need a new major folder (`src/contract/v2/`), never an edit in place. The app imports
this folder as its single source of truth (`src/lib/recipe-engine/schema.ts` re-exports it).

## Endpoint: `POST /api/recipes/generate`

`Content-Type: application/json` (anything else -> 415). Body over 16 KB -> 400. Max 30
ingredients, max 20 pantry names, max 20 excluded names. `count` is 3 (grid) or 1 (swap).

### Request (valid)

```json
{
  "ingredients": [{ "name": "فراخ" }, { "name": "رز" }, { "name": "بصل" }],
  "pantryIngredients": ["ملح", "زيت"],
  "mealType": "lunch",
  "servings": 2,
  "preferences": { "light": false, "quick": false, "difficulty": "any" },
  "excludedRecipeNames": [],
  "count": 3
}
```

`ingredients[].role` (`main` | `secondary`) is honored only for custom (non-catalog) names;
catalog names always use the taxonomy role. `excludedRecipeNames` carries every name suggested
this session (swap and "suggest others" must not repeat).

### 200 OK (real, mock provider)

```json
{
  "recipes": [
    {
      "id": "frk-rz-…",
      "name": "فراخ مع رز",
      "description": "فراخ مع رز بطريقة سهلة وسريعة.",
      "mealType": "lunch",
      "dishType": "rice",
      "servings": 2,
      "prepTimeMinutes": 10,
      "cookTimeMinutes": 20,
      "totalTimeMinutes": 30,
      "difficulty": "easy",
      "ingredients": [
        { "name": "فراخ", "quantity": 200, "unit": "g", "ingredientType": "selected", "optional": false }
      ],
      "steps": [{ "order": 1, "instruction": "جهّز فراخ وقطّعه.", "durationMinutes": 5 }],
      "tips": [],
      "optionalAdditions": [],
      "matchedIngredients": ["فراخ"],
      "matchStatus": "fully_matched"
    }
  ],
  "metadata": { "model": "m-ok", "attempts": 1, "requestId": "…" },
  "quota": { "limit": 5, "used": 1, "remaining": 4, "resetAt": 1796162400 }
}
```

`ingredientType`: `selected` (user picked it), `pantry` (household staple), `optional`
(small addition, always flagged in `optionalAdditions` too). `matchStatus`:
`fully_matched` | `needs_small_addition`. `resetAt` is epoch seconds of the next midnight
Africa/Cairo (DST-aware).

## Errors — one envelope, typed codes

```json
{ "error": { "code": "<ERROR_CODE>", "message": "…", "hint": "…", "requestId": "…" }, "quota": { "…": "only on RATE_LIMITED" } }
```

`message`/`hint` are Egyptian Arabic, safe to show. `requestId` is for support.

| code | HTTP | when (real example) |
| --- | --- | --- |
| `INVALID_REQUEST` | 400 | schema violation (e.g. `count: 2`), malformed JSON, >16 KB body, 31+ ingredients |
| `INVALID_REQUEST` | 415 | wrong or missing `Content-Type` |
| `INVALID_REQUEST` | 403 | Turnstile verification failed (only when `TURNSTILE_SECRET` is set) |
| `RATE_LIMITED` | 429 | daily cap (5/device/day), IP cap, or burst cap hit; body includes `quota` |
| `NO_VALID_RECIPES` | 422 | the AI answered but nothing passed the validator, or it returned an empty list with a reason |
| `AI_TIMEOUT` | 504 | overall deadline reached with no result |
| `AI_UNAVAILABLE` | 503 | every provider failed on infrastructure |

Real bodies (requestIds trimmed):

```json
// 400 INVALID_REQUEST
{ "error": { "code": "INVALID_REQUEST", "message": "الطلب فيه حاجة مش مظبوطة.", "requestId": "4aafc606", "hint": "راجع المكونات وجرّب تاني." } }
// 422 NO_VALID_RECIPES
{ "error": { "code": "NO_VALID_RECIPES", "message": "مش قادرين نطلع وصفة من المكونات دي.", "requestId": "de0f7b69", "hint": "جرّب تضيف مكوّن تاني أو تغيّر اختياراتك." } }
// 429 RATE_LIMITED
{ "error": { "code": "RATE_LIMITED", "message": "وصلت للحد المسموح.", "requestId": "ded219de", "hint": "محاولات النهارده خلصت، والعداد بيرجع من الأول يوم جديد." }, "quota": { "limit": 5, "used": 5, "remaining": 0, "resetAt": 1796162400 } }
// 503 AI_UNAVAILABLE
{ "error": { "code": "AI_UNAVAILABLE", "message": "خدمة الاقتراحات مش متاحة دلوقتي.", "requestId": "a5b18162", "hint": "جرّب تاني بعد شوية." } }
```

## Endpoint: `GET /api/quota`

Read-only counter for the visible 5/day pill. Never increments. Real response:

```json
{ "limit": 5, "used": 1, "remaining": 4, "resetAt": 1796162400 }
```

## Guarantees the UI can rely on

- Exactly `count` recipes on 200 (validator-enforced), or a typed error.
- A swap (`count: 1`) never returns a name in `excludedRecipeNames`, and consumes one quota unit.
- A failed generation refunds its quota unit.
- Quantities scale on the client (`scaleRecipe`); the API always returns the requested `servings`.
- No API key, account, or user text ever appears in responses or logs.
