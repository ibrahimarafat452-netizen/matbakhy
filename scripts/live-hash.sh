#!/usr/bin/env bash
# Live bundle fingerprint of a Pages host: sha256 of index.html and of every /assets/*.js|css it references (read-only GETs, no generation).
# Usage: bash scripts/live-hash.sh https://matbakhy.pages.dev   -> prints one line per file and a combined hash.
set -euo pipefail
H="${1:?host url}"; tmp=$(mktemp); curl -m 15 -fsS "$H/" -o "$tmp"
{ printf 'index.html %s\n' "$(sha256sum "$tmp" | cut -d' ' -f1)"
  for a in $(grep -oE '/assets/[^"]+\.(js|css)' "$tmp" | sort -u); do printf '%s %s\n' "$a" "$(curl -m 15 -fsS "$H$a" | sha256sum | cut -d' ' -f1)"; done; } | tee /tmp/live-hash.out
echo "COMBINED $(sha256sum /tmp/live-hash.out | cut -c1-16)"
