#!/usr/bin/env python3
"""defIds from the rule, not from a hand-written list (Ibrahim, 11 Dec 2026, via main).

The rule: a dish's defining ingredients are the ones the dish cannot be made without —
  the protein, the starchy base, and anything the dish's own name says it is made of.
Everything else can be swapped or left out. The name is read from the dish's own title, automatically.

This script derives that set for every dish from src/lib/ingredients/taxonomy.ts (the catalog: category
'protein' / 'carbs', and every name and alias a dish title can carry) and writes it to both places it lives:
scripts/defining.json (the source file) and public/library/index.json (defIds). Run it after a dish is added or
renamed; it is idempotent. functions/_lib/scoring.ts defOf() computes the same set at request time, so a stale
index can never hide a base again — the data and the code say the same thing.

Usage: python3 scripts/derive-def-ids.py [--dry-run]
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TAXONOMY = ROOT / "src/lib/ingredients/taxonomy.ts"
INDEX = ROOT / "public/library/index.json"
DEFINING = ROOT / "scripts/defining.json"

TASHKEEL = re.compile(r"[\u064B-\u065F\u0670\u0640]")


def normalize_text(s: str) -> str:
    """src/lib/ingredients/normalize.ts normalizeText, step for step."""
    s = unicodedata.normalize("NFKC", s)
    s = TASHKEEL.sub("", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ٱ", "ا"), ("ى", "ي"), ("ة", "ه"), ("ؤ", "و"), ("ئ", "ي")):
        s = s.replace(a, b)
    return re.sub(r"\s+", " ", s.lower()).strip()


def parse_catalog() -> dict[str, dict]:
    """id -> {nameAr, aliases, category, role} from the taxonomy's own entry helpers."""
    src = TAXONOMY.read_text(encoding="utf-8")
    out: dict[str, dict] = {}
    # V('id', 'name', ['a','b']), P(...), C(...), D(...)  -> category from the helper letter
    for letter, cat in (("V", "vegetables"), ("P", "protein"), ("C", "carbs"), ("D", "dairy")):
        for m in re.finditer(rf"\b{letter}\(\s*'([^']+)'\s*,\s*'([^']*)'(?:\s*,\s*\[([^\]]*)\])?\s*\)", src):
            ident, name, aliases = m.group(1), m.group(2), m.group(3) or ""
            out[ident] = {"nameAr": name, "aliases": re.findall(r"'([^']*)'", aliases), "category": cat, "role": "main"}
    # e('id', 'name', 'category', 'role', ['a','b'])
    for m in re.finditer(r"\be\(\s*'([^']+)'\s*,\s*'([^']*)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*(?:,\s*\[([^\]]*)\])?\s*\)", src):
        ident, name, cat, role, aliases = m.group(1), m.group(2), m.group(3), m.group(4), m.group(5) or ""
        out[ident] = {"nameAr": name, "aliases": re.findall(r"'([^']*)'", aliases), "category": cat, "role": role}
    return out


CAT = parse_catalog()


def bare(s: str) -> str:
    """The name with the definite article dropped from every word: «الفول السوداني» -> «فول سوداني»."""
    return " ".join(w[2:] if len(w) > 3 and w.startswith("ال") else w for w in normalize_text(s).split(" "))


def in_title(dish_name: str, ident: str) -> bool:
    """scoring.ts inTitle: any catalog name or alias of this id, of three letters or more, inside the dish name."""
    c = CAT.get(ident)
    if not c:
        return False
    t = bare(dish_name)
    for word in [c["nameAr"], *c["aliases"]]:
        n = bare(word)
        if len(n) < 3:
            continue
        if n in t:
            return True
    return False


def is_defining(dish_name: str, ident: str) -> bool:
    """scoring.ts isDefining, step for step."""
    c = CAT.get(ident)
    if not c:
        return True  # unknown/custom: assume it matters, never guess it away
    if c["role"] == "pantry":
        return False
    return c["category"] in ("protein", "carbs") or in_title(dish_name, ident)


def main() -> int:
    dry = "--dry-run" in sys.argv
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    defining = json.loads(DEFINING.read_text(encoding="utf-8")) if DEFINING.exists() else {}

    unknown = sorted({i for e in index for i in e["coreIds"] if i not in CAT and not i.startswith("custom:")})
    if unknown:
        print(f"core ids not in the parsed catalog (treated as defining, same as the code): {len(unknown)} {unknown[:8]}")

    changed, added, removed = [], {}, {}
    missed = {"protein": 0, "carbs": 0, "title": 0}
    for e in index:
        rule = [i for i in e["coreIds"] if is_defining(e["name"], i)]
        # a dish of only vegetables and dairy has no protein, starch or name ingredient: its first core id is what it
        # cannot be made without (scoring.ts defOf does the same at request time)
        rule = rule or e["coreIds"][:1]
        old = list(e.get("defIds") or [])
        # what the old hand list let through
        for i in e["coreIds"]:
            if i in rule and i not in old:
                c = CAT.get(i, {})
                if c.get("category") == "protein":
                    missed["protein"] += 1
                elif c.get("category") == "carbs":
                    missed["carbs"] += 1
                elif in_title(e["name"], i):
                    missed["title"] += 1
        if rule != old:
            changed.append((e["id"], e["name"], old, rule))
        for i in rule:
            if i not in old:
                added[i] = added.get(i, 0) + 1
        for i in old:
            if i not in rule:
                removed[i] = removed.get(i, 0) + 1
        # write both stores in the same shape they already use
        items = list(e.items())
        e.clear()
        for k, v in items:
            if k == "defIds":
                continue
            e[k] = v
            if k == "coreIds" and rule:
                e["defIds"] = rule
        row = defining.setdefault(e["id"], {})
        row["name"] = e["name"]
        row["core"] = e["coreIds"]
        row["def"] = rule
        row["how"] = "rule"

    if not dry:
        INDEX.write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        DEFINING.write_text(json.dumps(defining, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print(f"{'would change' if dry else 'changed'}: {len(changed)} of {len(index)} dishes")
    print("missed by the old hand list:", missed)
    print("most added ids:", sorted(added.items(), key=lambda x: -x[1])[:8])
    print("most removed ids:", sorted(removed.items(), key=lambda x: -x[1])[:8])
    print("samples:")
    for row in changed[:6]:
        print("  ", row)
    for want in ("af-008", "tb-032"):
        for e in index:
            if e["id"] == want:
                print(f"  {want} {e['name']}: core={e['coreIds']} def={e.get('defIds')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
