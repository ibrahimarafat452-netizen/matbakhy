#!/usr/bin/env bash
# Conflict check for a patch series (git format-patch files) against this branch. Read-only on the repo: works in a throwaway worktree.
# Usage: scripts/conflict-check.sh <patch-dir> [target-ref=HEAD]
# Output: (1) files touched by the series that ALSO changed on the target since the series' base, (2) the first patch that fails to apply, (3) result of a full 3-way apply.
set -u
P="${1:?patch dir}"; T="${2:-HEAD}"
ls "$P"/*.patch >/dev/null 2>&1 || { echo "no .patch files in $P"; exit 2; }
W=$(mktemp -d /tmp/cc.XXXXXX); git worktree add -q --detach "$W" "$T" || exit 2
trap 'git worktree remove --force "$W" >/dev/null 2>&1; rm -rf "$W"' EXIT
echo "target: $(git rev-parse --short "$T")  patches: $(ls "$P"/*.patch | wc -l)"
# base recorded in the first patch ("From <sha>" is the commit itself; use the series' parent if it exists here)
first=$(ls "$P"/*.patch | head -1); parent=$(git log -1 --format=%P "$(head -1 "$first" | awk '{print $2}')" 2>/dev/null | awk '{print $1}')
series_files=$(cat "$P"/*.patch | grep -E '^diff --git ' | sed -E 's#^diff --git a/(.*) b/.*#\1#' | sort -u)
echo "files touched by series: $(echo "$series_files" | wc -l)"
if [ -n "${parent:-}" ] && git cat-file -e "$parent" 2>/dev/null; then
  mine=$(git diff --name-only "$parent" "$T" | sort -u)
  echo "-- overlap (series files also changed on target since base $parent):"; comm -12 <(echo "$series_files") <(echo "$mine")
else echo "-- base commit of the series is not in this repo: overlap vs base unavailable; relying on apply test"; fi
cd "$W"; git config user.email cc@local; git config user.name cc
fail=0
for f in "$P"/*.patch; do
  if ! git am --3way --quiet "$f" >/tmp/cc.err 2>&1; then echo "-- FIRST FAILURE: $(basename "$f")"; git diff --name-only --diff-filter=U | sed 's/^/   conflict: /'; fail=1; git am --abort >/dev/null 2>&1; break; fi
done
[ $fail = 0 ] && echo "-- full series applies cleanly on $(git -C "$W" rev-parse --short HEAD)"
exit $fail
