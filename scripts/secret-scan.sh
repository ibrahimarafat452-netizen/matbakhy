#!/usr/bin/env bash
# Secret scan of the full git history before pushing to GitHub.
# Fails if any commit blob contains a known key pattern or a suspicious SECRET/TOKEN/KEY assignment.
# The public Turnstile SITE key and the Cloudflare account ID are allowlisted (they are public by design).
set -euo pipefail
cd "$(dirname "$0")/.."

ALLOW='0x4AAAAAAGbRmw_4IzQm6qad|d6a3743e50da5ad2035ca05fbd449d4e'
PATTERNS='AIza[0-9A-Za-z_-]{20,}|gsk_[0-9A-Za-z]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|0x4AAAAAA[0-9A-Za-z_-]{10,}|(SECRET|TOKEN|API_KEY)[[:space:]]*=[[:space:]]*[A-Za-z0-9_/-]{20,}'

hits=0
while IFS= read -r line; do
  # strip allowlisted public values, then re-test the remainder
  rest=$(printf '%s' "$line" | grep -oE "$PATTERNS" | grep -vE "^($ALLOW)" || true)
  if [ -n "$rest" ]; then
    # ignore pure placeholder/variable references like ${VAR} and example comments
    if printf '%s' "$line" | grep -qE 'REPLACE_WITH|<[a-z-]+>|\$\{'; then continue; fi
    echo "SUSPECT: $line"
    hits=$((hits + 1))
  fi
done < <(git grep -I -n -E "$PATTERNS" $(git rev-list --all) -- . ':(exclude)scripts/secret-scan.sh' 2>/dev/null || true)

if [ "$hits" -gt 0 ]; then
  echo "FAIL: $hits suspect line(s) in git history"
  exit 1
fi
echo "secret scan: clean across $(git rev-list --all --count) commits"
