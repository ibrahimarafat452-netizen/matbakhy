import json, glob, collections

keys = collections.Counter()
plain_salt = []
for p in sorted(glob.glob('public/library/dish/*.json')):
    d = json.load(open(p, encoding='utf-8'))
    did = d.get('id') or p.split('/')[-1][:-5]
    for ing in d['recipe'].get('ingredients') or []:
        if ing.get('optional'):
            continue
        u = (ing.get('unit') or '').strip().lower()
        n = (ing.get('name') or '')
        if u in ('can', 'cans'):
            keys[n] += 1
        if n.strip() == 'ملح' and ing.get('quantity') is None:
            plain_salt.append(did)
print('distinct can-line names:')
for k, v in keys.most_common():
    print('  ', v, k)
print('\nplain «ملح» lines with no quantity:', len(plain_salt), plain_salt[:10])
