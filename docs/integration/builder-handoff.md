# Builder handoff: wiring loqma-ui to the real backend

Audience: UI builder. Scope: Phase 8 step 2 — swap the 4 mock-backed hooks
(`useIngredients`, `useRecipes`, `useFavorites`, `useHistory`, plus `useQuota`)
to real implementations on contract v1.1. No component changes.

Everything below lives in the unified repo on branch `integration/ui`.

## 1. Ready-made pieces (use, do not rewrite)

| Piece | Path | Notes |
|---|---|---|
| API client | `src/lib/api/client.ts` | `generateRecipes(req, signal?)`, `getQuota(signal?)`, `ApiError` |
| Turnstile | `src/lib/turnstile.ts` | no-op unless `VITE_TURNSTILE_SITE_KEY` is set at build time |
| Contract v1.1 (zod + types) | `src/contract/schema.ts` (re-exported via `@/lib/recipe-engine/schema`) | `GenerateRequest`, `GenerateResponse`, `QuotaInfo`, `ErrorCode`, `Recipe`, taxonomy |
| Versioned storage | `src/services/storage/` | `createStore` + ready stores, see section 4 |

`src/ui/contract/*` are re-export shims to `@/contract/*` — the delivered copy was
byte-identical; keep importing from either path, they resolve to the same module.

## 2. Endpoints

- `POST /api/recipes/generate` — body: `GenerateRequest` (zod-validated server-side).
  - Full generation: `count: 3`.
  - **Swap one card**: `count: 1` with `excludedRecipeNames` = the other two + the swapped-out name.
  - **Suggest others**: `count: 3` with `excludedRecipeNames` = all currently shown names.
  - Response: `GenerateResponse { recipes: Recipe[], metadata: { model, attempts, requestId }, quota: QuotaInfo }`.
- `GET /api/quota` — no body, no Turnstile. Response: `QuotaInfo { limit, remaining, used, resetAt }`.
  `resetAt` is epoch ms at midnight Africa/Cairo (computed DST-aware server-side).
- `GET /api/health` — liveness only.

Errors: JSON `{ error: { code, message, hint?, requestId, reason? }, quota? }`.
`ApiError` in the client already parses this into `.code`, `.status`, `.requestId`,
`.hint`, `.quota`. Codes: `INVALID_REQUEST`, `RATE_LIMITED`, `CHALLENGE_REQUIRED`,
`AI_TIMEOUT`, `AI_UNAVAILABLE`, `NO_VALID_RECIPES`. `RATE_LIMITED` (429) carries
`error.reason`: `DEVICE_DAILY` | `IP_DAILY` | `GLOBAL_DAILY` | `BURST`.
What the UI must render distinctly (Arabic strings in the old UI's
`src/lib/strings.ts` if wording reference is needed):

- `RATE_LIMITED` + `reason: DEVICE_DAILY` (this phone hit the 5/day cap) vs `reason: GLOBAL_DAILY` (service-wide cap) — different texts; the plan's "DEVICE_DAILY/GLOBAL_DAILY codes" means this pair.
- `CHALLENGE_REQUIRED` (403) — handled inside the client (widget reset + one retry with a fresh token); it only reaches you if the retry also fails.
- `NETWORK` (client-side `ApiError` code, status 0) — offline/DNS/refused. One automatic retry on pure network failures already happens inside `generateRecipes`.
- `AI_UNAVAILABLE`, `AI_TIMEOUT`, `NO_VALID_RECIPES` — honest error states with retry.

## 3. Turnstile flow (already implemented in the client)

- Active only when `VITE_TURNSTILE_SITE_KEY` is set at build time; otherwise every
  function is a no-op and requests go out tokenless (local dev, mock, e2e).
- One managed offscreen widget; `getTurnstileToken()` executes and awaits a token.
- Tokens are single-use: every attempt (including retries) gets a fresh one — the
  client does this, do not cache tokens.
- On 403 `CHALLENGE_REQUIRED` the client resets the widget and retries once.

## 4. Storage scheme (`src/services/storage/`)

`createStore({ key, version, schema, defaults, migrations? })` — versioned,
zod-validated localStorage with in-memory fallback (private mode / quota / corrupt
JSON never throw). UI code must never touch `localStorage` directly.

| Key | Version | Store | Holds |
|---|---|---|---|
| `loqma.request` | 1 | `requestStore` | last request (ingredients, mealType, servings, preferences) |
| `loqma.usual` | 1 | `usualStore` | usual ingredients |
| `loqma.session` | 1 | `sessionStore` | last generation session (recipes + request) |
| `loqma.recipes` | 1 | `recipeCacheStore` | recipe cache, cap 60 (`cacheRecipes`, `cachedRecipe`) |
| `loqma.favorites` | 2 | `favoritesStore` | saved recipes (`isFavorite`, `toggleFavorite`) |
| `loqma.checklist` | 1 | `checklistStore` | per-recipe checked ingredients |
| `loqma.cook` | 1 | `cookStore` | cook-mode step progress |
| `loqma.pantry` | 1 | `pantryStore` | pantry list |

Migrations: `migrations[n]` upgrades version n → n+1 (favorites v1→v2 ships as the
reference example). The `loqma.` key prefix is internal only (app name is مطبخي);
do not rename keys — that would orphan stored data.

## 5. Mock / simulated endpoints for E2E

The vite dev/preview middleware (`vite.config.ts`, `apiDevPlugin`) serves the real
function handlers with `APP_ENV=test`:

- Provider is the deterministic mock; `MOCK_DELAY_MS=200` gives stable latency for
  skeleton/loading assertions.
- Header `x-mock-scenario` switches behavior for that request:
  `valid` (default), `empty`, `malformed`, `timeout`, `forbidden-main`, `duplicate`.
- `GET /api/__test-reset` wipes quota KV + the provider breaker. Test-only; call it
  in `beforeEach`.
- These knobs exist only in dev/preview; a production build has no middleware.

## 6. Rules and owner decisions that touch your work

- Demo badge stays behind `VITE_DEMO_MODE` (`src/ui/mock/flag.ts` reads it);
  `.env.production` sets it false. Both states must build and be tested.
- **App name confirmed by Ibrahim: مطبخي (Matbakhy).** `src/app/config.ts` is updated
  and is the single source for the old UI + manifest + title. The new UI's own
  strings/wordmark still say لُقمة — update them in your pass.
- **No privacy page** (owner decision): already removed in p8-3f74d895. Do not add
  any privacy notice or claims about data handling anywhere in the UI.
- Photo credits: small "الحقوق" link at the bottom of Home (already in p8-3f74d895,
  route `/credits`). Keep it out of Settings.
- Mock data is for tests/dev only and must never be presented as real output.
- `src/ui` is excluded from the repo's strict tsconfig/eslint; 8 delivered files
  carry `@ts-nocheck` headers (their original project compiled without
  `noUncheckedIndexedAccess`). When you rebuild hooks, write them under the repo's
  strict settings — new code you add outside those files gets fully checked.
