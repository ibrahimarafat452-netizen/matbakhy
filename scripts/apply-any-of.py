#!/usr/bin/env python3
"""Carry the «any one of» groups into the data that the engine reads.

public/library/any-of.json is the authoring source: dish id -> the ids of which any ONE satisfies the dish's vegetable part
(Ibrahim 2026-12-11 via main: «بيتزا خضار» must require vegetables, and a vegetable tray has no single base vegetable).

This script writes that group into public/library/index.json (`anyOf`) and removes a stale group from any dish that is no
longer listed. The dish file does not carry it - the engine reads the index, and the dish-file schema stays as it is.
scripts/library-consolidate.py reads this same file, so a regenerate keeps the group. Idempotent: run it after editing
any-of.json. Usage: scripts/apply-any-of.py [--check]
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GROUPS = json.load(open(os.path.join(ROOT, 'public/library/any-of.json'), encoding='utf-8'))
DISH_DIR = os.path.join(ROOT, 'public/library/dish')
INDEX = os.path.join(ROOT, 'public/library/index.json')
check = '--check' in sys.argv
changed = []

for did, ids in GROUPS.items():
    if not isinstance(ids, list) or not ids:
        sys.exit(f'{did}: a group must be a non-empty list of ids')
    if not os.path.exists(os.path.join(DISH_DIR, did + '.json')):
        sys.exit(f'{did}: listed in any-of.json but there is no dish file')

index = json.load(open(INDEX, encoding='utf-8'))
for row in index:
    want = GROUPS.get(row['id'])
    if want is None:
        if 'anyOf' in row:
            del row['anyOf']
            changed.append(f'index {row["id"]} (group removed)')
    elif row.get('anyOf') != want:
        row['anyOf'] = want
        changed.append(f'index {row["id"]}')
if changed and not check:
    with open(INDEX, 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, indent=1)

for c in changed:
    print(('would change ' if check else 'changed ') + c)
print(f'{len(GROUPS)} groups, {len(changed)} writes')
