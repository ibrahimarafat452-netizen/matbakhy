# -*- coding: utf-8 -*-
"""Why a dish is excluded for missing data, line by line - and what the library actually needs.

The healthy rule never guesses: an ingredient with no value, or with no known weight, excludes the dish as missing data
(unknown is never healthy). This report separates the two reasons, because they are fixed in different places:

  no_table          the food has no nutrition value at all  -> nutrition-table.json (USDA FoodData Central)
  no_quantity       the recipe line gives no amount          -> a declared portion weight, or the recipe's own amount
  piece_no_weight   the line says «1 piece» and the table has no weight for one piece -> a declared piece weight
  match_bug         the name matched the wrong food (مسلوقة read as سلق) -> the table's patterns

Usage: python3 scripts/healthy-gaps.py [--json out.json]
"""
import json, os, re, sys, glob, importlib.util
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
spec = importlib.util.spec_from_file_location('healthy_rule', os.path.join(HERE, 'healthy-rule.py'))
hr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hr)

ROOT = os.path.dirname(HERE)
DISH_DIR = os.path.join(ROOT, 'public', 'library', 'dish')


def classify(it, name):
    """Why this line cannot be weighed, or None when it can."""
    g = hr.grams(it, name)
    f = hr.food(name)
    if f is None:
        return 'no_table'
    if g is not None:
        return None
    q = it.get('quantity'); u = (it.get('unit') or '').strip()
    if q in (None, '', 0):
        return 'no_quantity'
    if u in ('piece', '') and not hr.piece_grams(name):
        return 'piece_no_weight'
    return 'other_unit'


def main():
    out = {'generated': '2026-12-05', 'rule': 'scripts/healthy-rule.py', 'table': 'scripts/nutrition-table.json', 'dishes': []}
    counts = {}
    for f in sorted(glob.glob(os.path.join(DISH_DIR, '*.json'))):
        d = json.load(open(f, encoding='utf-8'))
        j = hr.judge(d)
        if j['code'] != 'data':
            continue
        rec = d['recipe']
        lines = []
        for it in rec.get('ingredients') or []:
            n = hr.norm(it.get('name') or '')
            if hr.NONFOOD.search(n):
                continue
            if hr.SALTISH.search(n) and not re.search(r'مملح|مخلل', n):
                continue
            why = classify(it, n)
            if not why:
                continue
            if why == 'other_unit' and (hr.WATER.search(n) or hr.SPICEY.search(n) or hr.GARNISH.search(n)):
                continue
            lines.append({'name': it.get('name'), 'quantity': it.get('quantity'), 'unit': it.get('unit'), 'why': why,
                          'matched': (hr.food(n) or {}).get('match')})
        if not lines:
            continue  # pickle / cured: sodium, not a missing value
        for l in lines:
            counts[l['why']] = counts.get(l['why'], 0) + 1
        out['dishes'].append({'id': d['id'], 'name': rec.get('name'), 'servings': rec.get('servings'),
                              'dishType': rec.get('dishType'), 'reason': j['reason'], 'lines': lines})
    out['counts'] = counts
    out['dishes_total'] = len(out['dishes'])
    out['lines_total'] = sum(len(d['lines']) for d in out['dishes'])
    if '--json' in sys.argv:
        path = sys.argv[sys.argv.index('--json') + 1]
        json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('wrote', path)
    print('dishes blocked by a missing value or weight:', out['dishes_total'], '| lines:', out['lines_total'], '|', counts)
    by = {}
    for d in out['dishes']:
        by.setdefault(d['lines'][0]['why'], []).append(d['id'] + ' ' + d['name'])
    for k, v in by.items():
        print(' ', k, len(v), ':', ' | '.join(v[:6]))


if __name__ == '__main__':
    main()
