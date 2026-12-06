import json, glob

P = 'scripts/library-nutrition.json'
d = json.load(open(P, encoding='utf-8'))
rows = d if isinstance(d, list) else d.get('foods') or list(d.values())
can = {
    'yogurt': 170,      # Egyptian yogurt tub
    'fava': 250,        # a foul tin drained (gross 400)
    'tuna_can': 140,    # Egyptian tuna tin
    'cream': 170,       # cooking cream carton
    'tomato_paste': 400,
    'tomato': 400,      # tin of chopped tomatoes
    'grape': 400,       # vine leaves tin
    'red_beans': 250,
    'chickpeas': 250,
    'pineapple': 250,
    'artichoke': 400,
}
setk = 0
for r in rows:
    k = r.get('key')
    if k in can and r.get('can') is None:
        r['can'] = can[k]
        setk += 1
        print('can weight', k, '=', can[k])
open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
print('foods given a can weight:', setk)

filled = 0
for p in sorted(glob.glob('public/library/dish/*.json')):
    dish = json.load(open(p, encoding='utf-8'))
    changed = False
    for ing in dish['recipe'].get('ingredients') or []:
        if (ing.get('name') or '').strip() == 'ملح' and ing.get('quantity') is None:
            ing['quantity'] = 1
            ing['unit'] = 'tsp'
            changed = True
            filled += 1
    if changed:
        json.dump(dish, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('plain salt lines measured as 1 tsp:', filled)
