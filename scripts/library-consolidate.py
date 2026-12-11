#!/usr/bin/env python3
"""One source of truth for the static library: every dish file carries its own cuisine, coreIds, dishType and mealTypes,
and public/library/index.json is GENERATED from the dish files (never edited by hand, never patched at read time).
Classification comes from scripts/classify-library.py (rule based, deterministic); an unclassified dish keeps no
dishType/mealTypes and is reported, never guessed. Usage: library-consolidate.py [dish_dir] [index.json]  (run by library-build.sh)"""
import json, os, sys, importlib.util
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('classify_library', os.path.join(here, 'classify-library.py'))
cl = importlib.util.module_from_spec(spec); spec.loader.exec_module(cl)
dish_dir = sys.argv[1] if len(sys.argv) > 1 else 'public/library/dish'
index_path = sys.argv[2] if len(sys.argv) > 2 else 'public/library/index.json'
old = json.load(open(index_path))  # supplies coreIds / cuisine / order for dishes whose file does not carry them yet
any_of_path = os.path.join(os.path.dirname(os.path.abspath(index_path)), 'any-of.json')
ANY_OF = json.load(open(any_of_path)) if os.path.exists(any_of_path) else {}  # «any one of» groups (Ibrahim 2026-12-11)
oldById = {e['id']: e for e in old}
order = [e['id'] for e in old]
# Dish files that are not in the index yet (a new patch) are added, not silently dropped.
new_ids = sorted(f[:-5] for f in os.listdir(dish_dir) if f.endswith('.json') and f[:-5] not in oldById)
if new_ids: print('new dish files added to the index:', len(new_ids), new_ids)
out, unclassified = [], []
for did in order + new_ids:
    path = os.path.join(dish_dir, did + '.json')
    if not os.path.exists(path):
        out.append(oldById[did]); continue  # index-only seed row (not serveable)
    d = json.load(open(path)); e = oldById.get(did, {})
    # A dish that already carries a type keeps it: the rules have moved since those rows were written, and a
    # regenerate must not re-type 54 shipped dishes (dessert -> fried, salad -> pastry). The classifier fills gaps.
    keep_t, keep_m = d.get('dishType'), d.get('mealTypes')
    t, m = cl.classify({'id': did, 'name': d['name']})
    if keep_t: t, m = keep_t, (keep_m or m or ['lunch'])
    if not t and e.get('name'): t, m = cl.classify({'id': did, 'name': e['name']})  # the seed spelling can differ from the dish file spelling (كوسا/كوسة)
    if not t and e.get('dishType'): t, m = e['dishType'], (e.get('mealTypes') or ['lunch'])  # a name no rule types keeps the classification it already had instead of losing it
    d['coreIds'] = d.get('coreIds') or e.get('coreIds') or []
    if e.get('cuisine') or d.get('cuisine'): d['cuisine'] = d.get('cuisine') or e['cuisine']
    for k in ('dishType', 'mealTypes'): d.pop(k, None)
    if t:
        d['dishType'] = t; d['mealTypes'] = m
        d['recipe']['dishType'] = t; d['recipe']['mealType'] = m[0]
    else:
        unclassified.append(did + ':' + d['name'])
    json.dump(d, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
    row = {'id': did, 'name': d['name']}
    if d.get('cuisine'): row['cuisine'] = d['cuisine']
    if d.get('servedAsIs'): row['servedAsIs'] = True  # a سفرة item that needs no cooking
    # owner rule 2026-12-04: only an ingredient the reviewer gave a substitute for may be missing.
    swaps = []
    for ing in d.get('recipe', {}).get('ingredients', []):
        sub = (ing.get('substitute') or '').strip()
        if not sub or ing.get('optional'): continue
        n = (ing.get('name') or '').strip()
        if n: swaps.append({'for': n, 'text': sub})
    row.update({'coreIds': d['coreIds'], 'reviewed': d['reviewed'], 'hasContent': True})
    for k in ('kind', 'reqIds', 'curingDays', 'alts'):  # written by other passes, never recomputed here
        v = d.get(k) if d.get(k) is not None else e.get(k)
        if v is not None: row[k] = v
    if swaps: row['swaps'] = swaps[:16]
    if did in ANY_OF: row['anyOf'] = ANY_OF[did]  # «any one of» group: one of these satisfies the dish's vegetable/fish part
    if t: row['dishType'] = t; row['mealTypes'] = m
    out.append(row)
json.dump(out, open(index_path, 'w'), ensure_ascii=False, separators=(',', ':'))
print('consolidated', len(out), 'dishes; UNCLASSIFIED', unclassified)
