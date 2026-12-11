#!/usr/bin/env python3
"""Writes defIds (the 1-3 defining ingredients per dish) from scripts/defining.json into public/library/index.json.
scripts/defining.json is the one editable source: one line per dish, {"name","core","def","how"}. def must be a subset of the dish's coreIds.
Run after editing it. Touches only the defIds key (round-trip formatting is identical to the shipped index)."""
import json, sys
src = json.load(open('scripts/defining.json', encoding='utf-8'))
p = 'public/library/index.json'
idx = json.load(open(p, encoding='utf-8'))
bad = 0
for e in idx:
    row = src.get(e['id'])
    if not row:
        e.pop('defIds', None); continue
    if not row['def'] or len(row['def']) > 12 or not set(row['def']) <= set(e['coreIds']):
        print('BAD', e['id'], row['def'], e['coreIds']); bad += 1; continue
    # place defIds right after coreIds
    items = list(e.items()); e.clear()
    for k, v in items:
        if k == 'defIds': continue
        e[k] = v
        if k == 'coreIds': e['defIds'] = row['def']
if bad: sys.exit(1)
open(p, 'w', encoding='utf-8').write(json.dumps(idx, ensure_ascii=False, indent=1))
print('ok', sum(1 for e in idx if 'defIds' in e), 'of', len(idx))
