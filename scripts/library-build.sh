#!/usr/bin/env bash
# Seed -> static library index. Usage: scripts/library-build.sh <seed.json> [out]
set -euo pipefail
cd "$(dirname "$0")/.."
npx -y esbuild scripts/library-build.entry.ts --bundle --platform=node --format=esm --outfile=/tmp/library-build.mjs --log-level=warning
node /tmp/library-build.mjs "$@"
python3 scripts/library-consolidate.py "${LIBRARY_DISH_DIR:-public/library/dish}" "${2:-public/library/index.json}"  # single source of truth: classification + index generated from the dish files
python3 scripts/library-tags.py --check  # preference tags derived from the dish files + nutrition table (main 2026-12-06: generated, never hand-edited)
