# Rollback (Cloudflare Pages project `matbakhy`)

Rule: nothing is deployed without the owner's go. Do these steps only on an approved release.

## Before any deploy: record
1. Current production deployment (read-only API, token from the vault, never printed):
   `curl -m 15 -s -H "Authorization: Bearer $T" https://api.cloudflare.com/client/v4/accounts/d6a3743e50da5ad2035ca05fbd449d4e/pages/projects/matbakhy | jq '.result.canonical_deployment | {id, created_on}'`
2. Live bundle fingerprint: `bash scripts/live-hash.sh https://matbakhy.pages.dev` and keep the COMBINED line.
3. Write both into the release note.

Current production, re-recorded 2026-12-04 16:45 Cairo from the Pages API (read-only): deployment id `fd4bf668-b8fd-4955-b00c-731b2522bcdc` (short `fd4bf668`), created 2026-12-04 10:31 Cairo, commit `e4fc9db`.
Superseded record, kept so an older rollback target is not mistaken for current: `68796cd8-2686-41af-a31c-bd335446dc61`, main @ 966ecf0, recorded 2026-12-01 23:12 Cairo, COMBINED `dad03098928d7495`.
The COMBINED hash for `fd4bf668` is not in this file: run step 2 (`scripts/live-hash.sh`) and write it here before the next deploy. Step 1 must be re-run every time; a deployment id recorded in a doc goes stale on the next push to main.

## After deploy
Run `bash scripts/live-hash.sh https://matbakhy.pages.dev` again: COMBINED must differ from the recorded one and index.html must reference the new asset names. Then `curl -s https://matbakhy.pages.dev/api/health` must return `{"ok":true}`. Do at most one real generation, or none (health route only).

## Roll back
1. Dashboard: Workers & Pages > matbakhy > Deployments > the recorded deployment > Rollback to this deployment > confirm. (https://developers.cloudflare.com/pages/configuration/rollbacks/)
2. Or API: `curl -m 15 -s -X POST -H "Authorization: Bearer $T" https://api.cloudflare.com/client/v4/accounts/d6a3743e50da5ad2035ca05fbd449d4e/pages/projects/matbakhy/deployments/<RECORDED_ID>/rollback` (https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/rollback/).
3. After rollback: `bash scripts/live-hash.sh https://matbakhy.pages.dev` must equal the recorded COMBINED hash; health must be ok.
4. Env vars and KV are not rolled back (KV counters are day-keyed, so they need no repair).

## What was tested
- Tested (read-only, real output): step 1 returns the id above; live-hash.sh runs and is stable; health returns ok.
- NOT tested: the rollback POST itself, because it changes production. A rollback target must be a successful production deployment; ours is `68796cd8`. Test it on the first approved release window, or on a scratch Pages project if the owner allows creating one.
