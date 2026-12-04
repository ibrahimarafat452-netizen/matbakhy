# Staging integration plan: builder motion/game series (52 patches) onto work/ops-b230421
No production merge, no production deploy. Everything below runs in a throwaway worktree, then on the staging Pages project `matbakhy-staging` (mock provider, no secrets, not shared).

## Base check (done)
- The series' base 92eef84 is an extract of main at 959dd56. 959dd56 IS in this repo and the whole series applies cleanly to it (`git am --3way`, 52 of 52), so 959dd56 is the true base.
- work/ops-b230421 is 42 commits ahead of 959dd56. Series touches 95 files, the branch touches 55; 8 overlap.

## Method (repeatable)
1. `git worktree add /tmp/x 959dd56 && cd /tmp/x && git am --3way patches/0*.patch` (clean), tag the tip `series`.
2. In another worktree from work/ops-b230421: `git merge --no-commit --no-ff series`, list conflicts, resolve per the table, run checks, commit on `integration/staging` (a new branch, never on main).
3. Later patches (0053+): apply onto `series` first (same method) so the base stays clean, then re-merge.
4. `scripts/conflict-check.sh <patch-dir> <ref>` prints the first failing patch and files.

## Conflict result (real merge attempt, 5 conflicted files of 8 overlapping)
| File | Conflict | Proposed resolution | Needs a decision |
|---|---|---|---|
| src/data/dish-library.json | add/add. Builder's copy equals my v2 library except 4 dishes (lib-005, 076, 077, 106) | Take the branch version (it has the reviewer-approved polish) | No |
| src/ui/hooks/useRecipes.ts | Branch: 3 recipes per request, persistent inline soft error. Series: one recipe per request ("contract v1.2"), quiet suggest-another, no softError | Take the series for count=1; keep the branch's softError path for 403/failed suggest | YES: owner decision was one recipe per request plus "اقترح غيرها", so the series direction matches. Confirm the inline error message is wanted |
| src/ui/pages/Cooking.tsx | Line-height / small-screen font | Take the series | No |
| src/ui/tailwind.config.js | Series moves colors to CSS variables (tokens.css) | Take the series BUT re-apply the AA fix from bf88216: herb-700 #586F46 and tomato-700 #A44E38. The series tokens.css has herb-700 90 113 71 (#5A7147) and tomato-700 199 58 36 (#C73A24), i.e. the pre-fix herb and a different tomato | YES (designer): the series' `tomato` (232 69 44) is not the 959dd56 `#C9664B`. It changes the brand palette, and the herb-700 contrast regression comes back |
| tests/e2e-ui/ui.spec.ts | Both sides add tests; branch tests assume 3 cards and the inline error | Keep both sets; rewrite the branch tests for 1 card | No (mechanical) |
Auto-merged without conflict but worth a re-test: src/ui/app/store.tsx, src/ui/pages/Results.tsx, src/ui/strings/ar.ts.

## Checks after the merge (gate G6, same commit hash)
tsc, eslint, vitest (unit), playwright UI e2e, production build, secret scan, security greps (no dangerouslySetInnerHTML, no key in bundle, CSP). Then deploy to matbakhy-staging only, and compare the bundle hash.

## Risks
- The series assumes contract v1.2 (count=1). The backend already accepts count 1 or 3, so no server change is needed. Quota: each request is one reservation either way.
- The e2e tests of the branch, and G3 (3 suggestions never repeat), must run on the merged UI.
- Items 0053+ (food map, story cards, tips, hands-in-food, fire ambience) are not in this set: re-run the method when they arrive.
