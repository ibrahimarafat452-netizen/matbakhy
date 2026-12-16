# مطبخ سندس · Matbakh Sundus

An Egyptian-Arabic cooking app that answers one question: **«النهارده هتاكل إيه؟»** — what am I
cooking today? You tell it what is in your fridge, it answers with three dishes you can actually
cook right now, in the Egyptian kitchen's own language.

**Live:** https://matbakhy.pages.dev

No accounts, no payments, no ads, no fake ratings, no nutrition numbers shown to the cook. The
audience is the person standing in front of an open fridge on a phone with one hand free.

| First run | Home | Ingredients | Results | Dish |
|---|---|---|---|---|
| ![first run](docs/screenshots/first-run.jpg) | ![home](docs/screenshots/home.jpg) | ![ingredients](docs/screenshots/ingredients.jpg) | ![results](docs/screenshots/results.jpg) | ![dish](docs/screenshots/dish.jpg) |

## What it does

- **Cook from what you have.** Pick ingredients (or type your own), choose a meal, get three dishes
  ranked by what is ready now, what is missing, and whether the dish belongs to that meal.
- **637 dishes, offline first.** The whole dish library, the images and the search live on the
  device. After the first open the app works with the network off.
- **«فاجئني»** — surprise me: a weighted mix over the local library (Egyptian non-famous first, then
  non-Egyptian, then famous Egyptian), never the same dish twice in a session, never a salad or a dip.
- **Cook mode** with steps, timers, servings scaling and a shopping list for what is missing.
- **Saved recipes, history, meal reminders** (web push, quiet hours 23:00–06:00 Cairo).
- **Accessibility and language**: RTL throughout, Arabic-Indic digits, 48 px touch targets, reduced
  motion honoured from the system and from an in-app switch.

## Stack and why

| Layer | Choice | Why this one |
|---|---|---|
| UI | React 19 + TypeScript | one component model for a phone-first SPA; types carry the API contract |
| Build | Vite 7 | fast dev loop, and the build emits the hashed asset list the service worker generator reads |
| Styling | Tailwind CSS v4 + CSS custom properties | the palette lives in `src/ui/styles/tokens.css`, one file to change a colour |
| Motion | Framer Motion | the splash, cards and sheets; `prefers-reduced-motion` respected |
| Routing | React Router 7 | real URLs per screen (`/stove`, `/cook/:id`) so a shared link opens the dish |
| Validation | Zod | the AI response is parsed, never trusted |
| API | Cloudflare Pages Functions | the same deploy as the static site, no separate server to run |
| Storage | Cloudflare KV | quota counters, push index keys, feedback notes — all small and TTL'd |
| Tests | Vitest + Playwright | 1,186 unit/integration tests in 180 files, plus browser specs |
| Hosting | Cloudflare Pages | free tier, edge, and `version.json` per deploy for verification |

## Architecture

```
src/
  app/          entry, router, app config (the app name lives here and nowhere else)
  contract/     the API contract: schemas, taxonomy snapshot, storage types - single source of truth
  lib/          client logic: api client, library (bundle, IndexedDB, matcher, dish search), pwa,
                prep (first-run download), push client, ingredients (normalise, gender, phrase)
  services/     versioned storage (favorites, history, pantry, request, usual)
  ui/           screens (pages/), components, hooks, the app store, Arabic copy (strings/ar.ts)
  data/         health.json and the static data the UI reads
functions/      the API (Pages Functions)
  api/          recipes/generate, quota, note, report, push/{key,subscribe,unsubscribe}, health, ev
  internal/     owner-only views (key-gated, 404 by default)
  _lib/         handler pipeline, provider chain, quality gates, library ranking, quota, prompt
public/library/ the dish library: one JSON per dish (source of truth) + index.json mirror + tags.json
public/art/     dish-type art, ingredient tiles, scenes, mascot poses
scripts/        build (icons, library bundle, prep manifest, service worker, prerender), audits, release
push-worker/    the cron Worker that sends the meal reminder (separate Worker: Pages has no cron)
```

**State.** One store (`src/ui/app/store.tsx`) holds the request, the results, the quota and the
preferences. Components never import it directly: they use the hooks in `src/ui/hooks/`, so a screen
cannot reach into state it does not own. Persistence goes through the versioned stores in
`src/services/storage/` (keys carry a version so an old shape is migrated, not crashed on).

**Request pipeline.** The client sends the selection, the meal, the servings and the preferences.
The server ranks the library first (`functions/_lib/library.ts`): meal fit, missing ingredients, the
picked protein, the cuisine, a complete plate. Only if the library cannot answer does the AI chain
run, and its output is parsed against the schema, gated for language and method, and sanitised before
it can reach a screen. A raw model answer is never shown.

**Contract.** `src/contract/` is the one place the API shapes, the taxonomy and the storage types are
defined; the server and the client both import it, so a field cannot drift between them.

## Offline strategy

The app is built to be opened with no connection, which drives three separate mechanisms.

**1. The shell** — `scripts/build-sw.mjs` generates the service worker after every build. It precaches
the app shell and the hashed assets (plus the first-screen photos and the ingredient tiles, ~179 KB),
runtime-caches static GETs, never caches `/api/*`, and serves the cached shell for a navigation when
the network is gone.

**2. The first-run preparation screen** — a fresh install does not race the first screen for the
connection. `src/ui/app/PrepGate.tsx` shows the splash's own picture with one line («بنجهّز مطبخ
سندس…») while `src/lib/prep.ts` downloads the whole offline set in one continuous pass: the manifest
is built at deploy time (`scripts/build-prep-manifest.mjs` → `dist/prep-manifest.json`, **568 files,
37.2 MB**). The cursor is written to `localStorage` after every file, so a dropped connection resumes
where it stopped instead of starting over; the screen then offers «حاول تاني» (resume) or «ادخل
التطبيق باللي عندي» (enter with what is on the device, and the rest is fetched quietly on a later
open). No percentage, no file counter.

Measured on a fresh profile against production: the screen appears **376 ms** after navigation, the
568 files finish in **14.9 s** on a fast link, and after that **568/568 files resolve with the
network off**.

**3. The library on the device** — the dish bundle (`/library/dishes.bundle.json`, 637 dishes,
1.72 MB) is fetched once after the first paint and kept in IndexedDB (`src/lib/library/localStore.ts`),
so matching happens on the phone. Opening the results went from **8,659 ms to 1,252 ms** with the
identical 15-dish order, and an offline results screen answers in **204 ms**.

## The data pipeline

- **One dish, one file.** `public/library/dish/<id>.json` is the source of truth (name, description,
  meal types, dish type, servings, times, ingredients with quantities and units, steps). `index.json`
  is a mirror built from those files; a test fails if the two disagree.
- **Classification.** Every dish carries `mealTypes` and `dishType`; `tags.json` carries the derived
  signals (healthy / healthy-with-a-condition, economy, quick, minutes, cost per serving, nutrition).
  The health data exists twice on purpose (`src/data/health.json` and `public/library/tags.json`) and a
  binding test fails on drift.
- **Ranking.** The library ranks, the model is the fallback. Ranking is deterministic and testable:
  meal fit (own meal 100, nearest 60, another meal 20), a discount for missing non-essential
  ingredients, then the picked protein, the cuisine, and a complete-plate tie-break.
- **«فاجئني».** A weighted pick over the local library with a per-session memory, so the same dish
  does not come twice; salads and dips are excluded by a fixed rule.
- **Audits.** `scripts/audit-*.py` walk the library for classification drift, impossible quantities,
  broken ingredient names and tag inconsistencies; their findings are the input to data commits.

## Tests

```sh
npm test          # 1,186 unit + integration tests across 180 files
npm run test:e2e  # Playwright against a production build
npm run typecheck # tsc, zero errors
```

The suite covers the ranking order, the API contract, the quota and burst limits, the push schedule
(Cairo, DST-safe, quiet hours), the prep cursor and resume, the offline matcher, the Arabic copy
rules (digits, gender) and the data invariants above. Tests that measure a rule that changed are
corrected with the reason in the comment; none are deleted and none are skipped.

## Running it

```sh
npm install
npm run dev       # UI + API on the built-in mock provider (no keys needed)
npm test
npm run build     # tsc + vite + prerender + service worker -> dist/
```

Real providers are optional: copy `.dev.vars.example` to `.dev.vars` and add any subset of the
provider keys (Gemini, Groq, Workers AI). Missing providers are skipped, the chain fails over, and
`npm run smoke:ai` exercises the real chain.

## Deploying

One command from a clean tree, `scripts/release-production.sh`: it runs tsc and the tests, builds with
the production flags, deploys with the production KV binding and writes `dist/version.json` with the
commit sha, then checks `/api/health`. `version.json` on the domain is the proof a deploy landed —
"Deployment complete" is not. Rollback steps live in `ROLLBACK.md`; the KV budget and its traps in
`docs/KV-BUDGET.md`.

## Design decisions

**A PWA, not a store app.** The audience opens a link from a WhatsApp message, not an app store:
no install step, no review cycle, and one deploy serves every phone. Installing to the home screen is
still offered, so the app that matters (offline cooking) behaves like a native one without the store
in the path. A store build would have added a week per release and a review risk for zero reach.

**Offline by preloading, not by a clever service worker.** A smart cache that fills as you browse
guesses what you will need, and the guess is wrong exactly when the network is gone. Instead one
manifest lists every file the app needs (568 files, 37.2 MB), and the first run downloads it in one
resumable pass with a stored cursor. The trade is a visible first-run wait, paid once, in exchange
for a guarantee: after that screen finishes, every dish and every photo is on the device.

**No accounts, no sign-up.** A cooking app should answer in the time it takes to open the fridge, and
a login is the longest step in any funnel. Everything personal (favourites, history, pantry) stays on
the device in versioned local storage; the server keeps quota counters and an anonymous signed device
cookie, nothing that identifies a person. That also removes the data a breach could take.

## Licence and credits

No code licence is declared in this repository yet, so all rights are reserved by default; the
photography and art are licence-checked per file in `LICENSES.md` and `LICENSES-pool.md`, including
the CC BY / CC BY-SA attributions the app shows in Settings > حقوق الصور.
