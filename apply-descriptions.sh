#!/usr/bin/env bash
# Batch 1 of the library descriptions, prepared 2026-12-05 by the independent reviewer. Not yet applied.
# Ten dishes, everyday Egyptian home food plus the two most common non-Egyptian ones.
#
# Usage, from the repo root:   bash apply-descriptions.sh descriptions-batch-1.json
# Idempotent: a second run reports "already applied" and changes nothing.
#
# It edits ONLY the "description" value inside each dish file, as text, so the file's own formatting,
# key order and trailing newlines are untouched and the diff is one line per dish.
set -euo pipefail
cd "$(dirname "$0")"
MAP="${1:-descriptions-batch-1.json}"
FLAG="${2:-}"
[ -f "$MAP" ] || { echo "no map file: $MAP"; exit 1; }

python3 - "$MAP" "$FLAG" <<'PY'
import json, re, sys
map_path = sys.argv[1]
FORCE = len(sys.argv) > 2 and sys.argv[2] == "--force"
items = json.load(open(map_path, encoding="utf-8"))
changed = same = 0
for did, new in items.items():
    path = "public/library/dish/%s.json" % did
    try:
        raw = open(path, encoding="utf-8").read()
    except FileNotFoundError:
        print("MISSING FILE: %s" % path); sys.exit(1)
    d = json.loads(raw)
    cur = (d.get("recipe") or {}).get("description") or ""
    if cur == new:
        print("%s: already applied" % did); same += 1; continue
    # Guard: only replace a placeholder. A description someone has really written must never be overwritten.
    tpl = "%s، طبق %s" % (d.get("name", ""), d.get("cuisine", ""))
    # Some files carry a cuisine label that differs from the one baked into the placeholder
    # (wd-028 says "طبق عالمي" while its cuisine field says "روسي"). Accept any short
    # "<name>، طبق <word>" placeholder too, but never a description that says anything else.
    tpl_loose = re.fullmatch(re.escape(d.get("name", "")) + r"، طبق [^،\s][^،]{0,24}", cur) is not None
    if cur != tpl and not tpl_loose and not FORCE:
        print("%s: REFUSED - current description is not the template: %s" % (did, cur[:60])); sys.exit(1)
    if raw.count('"description"') != 1:
        print("%s: REFUSED - more than one description key" % did); sys.exit(1)
    # Replace just the value, keeping the key, the colon and the spacing as they are.
    value = json.dumps(new, ensure_ascii=False)
    out, n = re.subn(r'"description":\s*"(?:[^"\\]|\\.)*"', '"description": ' + value, raw, count=1)
    if n != 1:
        print("%s: REFUSED - description value not found as text" % did); sys.exit(1)
    json.loads(out)  # must still parse
    open(path, "w", encoding="utf-8").write(out)
    print("%s: written" % did); changed += 1
print("done: %d written, %d already applied, %d total" % (changed, same, len(items)))
PY

echo
echo "Then:  npm run build   (library-consolidate copies name/cuisine into the index; descriptions live in the dish file)"
echo "Check: grep -c '، طبق ' public/library/dish/*.json | grep -v ':0' | wc -l    # expect 167 left"
