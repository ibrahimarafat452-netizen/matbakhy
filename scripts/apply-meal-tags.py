#!/usr/bin/env python3
"""Meal tags from the meal-fit data the ranking already uses (owner rule, Ibrahim 11 Dec 2026, via main).

A dish whose family has a real place in another meal gets that meal's tag too. The two tables are the ones the
ordering already reads (functions/_lib/library.ts MEAL_SPREAD for the family list, src/lib/library/mealFit.ts
MEAL_COURSE for the course slot), so the tag says exactly what the ranking believes, not a new opinion.

The rule, in full:
  1. the dish's dishType is in MEAL_SPREAD[meal]                     (the family belongs to that meal at all)
  2. courseRank(meal, dishType) <= 2                                 (a real course slot: 0, 1 or 2 - never the
                                                                      last-resort tier 3/4 and never "absent")
  3. breakfast is only added to a dish already tagged breakfast      (the tables put legumes at breakfast for
                                                                      فول and طعمية; without this every bean stew
                                                                      would become a breakfast dish)
A tag is never removed, and dishes tagged only snack/dessert/pickles are left alone.

Usage: python3 scripts/apply-meal-tags.py [--dry-run]
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "public/library/index.json"
DISH_DIR = ROOT / "public/library/dish"

MEALS = ["breakfast", "lunch", "dinner"]

# functions/_lib/library.ts:170
MEAL_SPREAD = {
    "breakfast": ["eggs", "legumes", "dairy", "bread", "pastry", "dip", "salad", "sandwich"],
    "lunch": ["stew", "rice", "grill", "stuffed", "fish", "pasta", "legumes"],
    "dinner": ["rice", "stew", "grill", "fish", "pasta", "legumes", "stuffed", "sandwich", "eggs", "dip", "salad", "side", "pastry", "generic"],
}

# src/lib/library/mealFit.ts MEAL_COURSE
MEAL_COURSE = {
    "breakfast": {"legumes": 0, "eggs": 0, "fried": 0, "pastry": 0, "generic": 0, "dip": 1, "sandwich": 1, "salad": 2, "side": 3},
    "lunch": {"stew": 0, "grill": 0, "fish": 0, "stuffed": 0, "fried": 0, "generic": 0, "rice": 1, "pasta": 1, "soup": 2, "salad": 3, "dip": 3, "legumes": 3, "sandwich": 3, "pastry": 3, "side": 4},
    "dinner": {"sandwich": 0, "soup": 0, "eggs": 1, "dip": 1, "legumes": 1, "salad": 1, "generic": 1, "fish": 2, "fried": 2, "pasta": 2, "rice": 2, "stew": 2, "grill": 3, "stuffed": 3, "side": 3, "pastry": 3},
}

COURSE_MAX = 2


def fits(meal: str, dish_type: str | None) -> bool:
    if not dish_type or dish_type not in MEAL_SPREAD[meal]:
        return False
    rank = MEAL_COURSE[meal].get(dish_type)
    return rank is not None and rank <= COURSE_MAX


_PRIMARY: dict[str, str | None] = {}


def recipe_meal(dish_id: str) -> str | None:
    """The meal the dish file itself calls its own (recipe.mealType), read once per dish."""
    if dish_id not in _PRIMARY:
        path = DISH_DIR / f"{dish_id}.json"
        try:
            _PRIMARY[dish_id] = (json.loads(path.read_text(encoding="utf-8")).get("recipe") or {}).get("mealType")
        except Exception:
            _PRIMARY[dish_id] = None
    return _PRIMARY[dish_id]


def added_meals(tags: list[str], dish_type: str | None) -> list[str]:
    if not any(m in MEALS for m in tags):
        return []
    out = []
    for meal in MEALS:
        if meal in tags:
            continue
        if meal == "breakfast" and "breakfast" not in tags:
            continue
        if fits(meal, dish_type):
            out.append(meal)
    return out


def main() -> int:
    dry = "--dry-run" in sys.argv
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    changed = []
    for entry in index:
        tags = list(entry.get("mealTypes") or [])
        add = added_meals(tags, entry.get("dishType"))
        if not add:
            continue
        merged = set(tags) | set(add)
        # the dish's own primary meal stays first (the dish file's recipe.mealType, else the order it already had): the
        # first tag is what the app shows as the dish's meal, so sorting alphabetically put «dinner» in front of «lunch»
        primary = recipe_meal(entry["id"])
        new = ([primary] if primary in merged else []) + [m for m in MEALS if m in merged and m != primary] + \
              [t for t in tags if t in merged and t != primary and t not in MEALS]
        changed.append((entry["id"], entry["name"], tuple(tags), tuple(new)))
        entry["mealTypes"] = new

    for dish_id, name, old, new in changed:
        path = DISH_DIR / f"{dish_id}.json"
        if not path.exists():
            print(f"missing dish file: {dish_id} {name}")
            continue
        dish = json.loads(path.read_text(encoding="utf-8"))
        dish["mealTypes"] = list(new)
        if not dry:
            path.write_text(json.dumps(dish, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # the first tag is the meal the app shows, so every list keeps the dish's own meal in front (a plain sort put dinner first)
    reordered = 0
    for entry in index:
        tags = list(entry.get("mealTypes") or [])
        if len(tags) < 2:
            continue
        primary = recipe_meal(entry["id"])
        new = ([primary] if primary in tags else []) + [m for m in MEALS if m in tags and m != primary] + \
              [t for t in tags if t != primary and t not in MEALS]
        if new == tags:
            continue
        reordered += 1
        entry["mealTypes"] = new
        path = DISH_DIR / f"{entry['id']}.json"
        if path.exists() and not dry:
            dish = json.loads(path.read_text(encoding="utf-8"))
            dish["mealTypes"] = new
            path.write_text(json.dumps(dish, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"reordered: {reordered} dishes")

    if not dry:
        INDEX.write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    counts = {}
    for _, _, old, new in changed:
        counts[(tuple(sorted(old)), tuple(new))] = counts.get((tuple(sorted(old)), tuple(new)), 0) + 1
    print(f"{'would change' if dry else 'changed'}: {len(changed)} dishes")
    for (old, new), n in sorted(counts.items(), key=lambda x: -x[1]):
        print(f"  {old} -> {new}: {n}")
    by_meal = {m: sum(1 for e in index if m in (e.get('mealTypes') or [])) for m in MEALS}
    both_ld = sum(1 for e in index if {'lunch', 'dinner'} <= set(e.get('mealTypes') or []))
    both_bd = sum(1 for e in index if {'breakfast', 'dinner'} <= set(e.get('mealTypes') or []))
    all_three = sum(1 for e in index if {'breakfast', 'lunch', 'dinner'} <= set(e.get('mealTypes') or []))
    print(f"after: breakfast={by_meal['breakfast']} lunch={by_meal['lunch']} dinner={by_meal['dinner']}")
    print(f"after: lunch+dinner={both_ld} breakfast+dinner={both_bd} all three={all_three}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
