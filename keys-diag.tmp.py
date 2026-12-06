import json, glob, importlib.util

spec = importlib.util.spec_from_file_location('lt', 'scripts/library-tags.py')
lt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lt)

can_lines, salt_noqty, unmeasured = [], [], []
for p in sorted(glob.glob('public/library/dish/*.json')):
    d = json.load(open(p, encoding='utf-8'))
    did = d.get('id') or p.split('/')[-1][:-5]
    bad = []
    for ing in d['recipe'].get('ingredients') or []:
        if ing.get('optional'):
            continue
        u = (ing.get('unit') or '').strip().lower()
        f = lt.match_food(ing.get('name') or '')
        if u in ('can', 'cans'):
            can_lines.append((did, ing.get('name'), ing.get('quantity'), f and f.get('key')))
        if 'ملح' in (ing.get('name') or '') and ing.get('quantity') is None:
            salt_noqty.append((did, ing.get('name')))
        if not f:
            bad.append('not in table: ' + (ing.get('name') or ''))
        else:
            g, why = lt.to_grams(f, ing.get('quantity'), ing.get('unit'))
            if g is None:
                bad.append('%s: %s' % (ing.get('name'), why))
    if bad:
        unmeasured.append((did, bad))

print('can lines:', len(can_lines))
for c in can_lines[:12]:
    print('   ', c)
print('salt lines with no quantity:', len(salt_noqty), salt_noqty[:8])
print('dishes with an unmeasured line:', len(unmeasured))
