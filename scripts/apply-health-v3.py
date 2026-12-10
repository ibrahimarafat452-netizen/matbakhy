#!/usr/bin/env python3
"""Bind the reviewed health classification v3 (src/data/health.json) to the served tags file.

Owner rule (Ibrahim, via main 2026-12-08): «صحي» is decided by the dish-by-dish review, not by the old tag numbers.
src/data/health.json is the review; public/library/tags.json is what the app and the API actually read. This script copies
the verdict into the served file so both say the same thing, and only touches the two health fields of each row.

Run from the repo root:  python3 scripts/apply-health-v3.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HEALTH = ROOT / "src" / "data" / "health.json"
TAGS = ROOT / "public" / "library" / "tags.json"


def dump(path: Path, rows) -> None:
    # the file's own format: one field per line, no indentation (json.dump(..., indent=0)), raw Arabic
    path.write_text(json.dumps(rows, indent=0, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> int:
    health = json.loads(HEALTH.read_text(encoding="utf-8"))
    dishes = health["dishes"]
    rows = json.loads(TAGS.read_text(encoding="utf-8"))
    changed = 0
    for row in rows:
        entry = dishes.get(row["id"])
        if entry is None:
            print(f"!! {row['id']} has no reviewed verdict", file=sys.stderr)
            continue
        healthy = entry["v"] != "unhealthy"
        condition = " | ".join(t for t in entry.get("t") or [] if t and t.strip())
        if row.get("healthy") != healthy or (row.get("healthyCondition") or "") != condition:
            changed += 1
        row["healthy"] = healthy
        row["healthyCondition"] = condition
    dump(TAGS, rows)
    counts = {"healthy": 0, "conditional": 0, "unhealthy": 0}
    for entry in dishes.values():
        counts[entry["v"]] += 1
    print(f"rows={len(rows)} changed={changed} verdicts={counts}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
