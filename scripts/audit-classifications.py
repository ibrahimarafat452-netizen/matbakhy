"""The class of bug, not tonight's three instances (main 2026-12-06).

The nutrition table carries no protein column at all - it stores kcal, fat, sat, sodium, fibre, sugar, and the protein test
in library-tags.py is grams of protein-classified food, not a protein figure. So the question "more than 5 g protein and in
no classification" is asked here in the form the data can answer: a row whose own category says it is protein, cheese,
legume or dairy, but whose key is in none of the classifications the rule actually reads. Those rows count as nothing:
they are neither vegetable, legume, protein nor starch, so a dish built on them reads as having no protein source.

The second question is sodium: a row above 400 mg per 100 g that is in no salty/brine classification.

Nothing is fixed here. Run it, read the two lists, then fix in one pass.
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'library-tags.py'), encoding='utf-8').read()
ns = {'__name__': 'audit', '__file__': os.path.join(HERE, 'library-tags.py')}
exec(compile(src, 'library-tags.py', 'exec'), ns)
PROTEIN_KEYS = ns['PROTEIN_KEYS']; LEGUME_KEYS = ns['LEGUME_KEYS']; NONESS = ns['NONESSENTIAL_EXPENSIVE']
BRINE_KEYS = ns['BRINE_KEYS']

rows = json.load(open(os.path.join(HERE, 'library-nutrition.json'), encoding='utf-8'))
rows = rows['foods'] if isinstance(rows, dict) else rows

PROTEINISH = {'protein', 'cheese', 'legume', 'dairy'}
# main 2026-12-06: cheese is classified as cheese and stays out of the protein list on purpose, and dairy is not a protein
# source at all - a rice pudding must not clear a protein floor. Named here so the audit stays quiet about them and loud
# about anything new.
DELIBERATE_NOT_PROTEIN = {'milk', 'yogurt', 'labneh', 'cream', 'bechamel'}
SALTY = set(BRINE_KEYS) | {'salt', 'fesikh', 'basterma', 'sausage', 'sujuk', 'tuna_can', 'stock_cube', 'soy_sauce',
                            'salted_butter', 'luncheon', 'canned_meat'}
# deliberately not in a brine classification, with the reason: bread is salty because bread is salty, and a sauce is salty
# because it is a sauce. They are true figures and they stay (main 2026-12-06).
KNOWN_NOT_BRINE = {'teriyaki', 'hot_sauce', 'mustard', 'ketchup', 'mayonnaise', 'margarine', 'breadcrumbs',
                   'bread_fino', 'toast', 'tortilla', 'bread',
                   'crab_stick'}  # processed seafood: its sodium is the processing, and there is no brine to classify

p_bad = [r for r in rows if (r.get('cat') or '') in PROTEINISH and r['key'] not in PROTEIN_KEYS and r['key'] not in LEGUME_KEYS
         and (r.get('cat') or '') != 'cheese' and r['key'] not in DELIBERATE_NOT_PROTEIN]
na_bad = [r for r in rows if (r.get('na') or 0) > 400 and r['key'] not in SALTY and r['key'] not in KNOWN_NOT_BRINE
          and (r.get('cat') or '') != 'cheese']  # cheese sodium is the cheese, not a brine

print('rows in the table: %d (a protein column: %d of them)' % (len(rows), sum(1 for r in rows if 'protein' in r)))
print('\nA protein/cheese/legume/dairy row that counts as nothing: %d (cheese and dairy are deliberate, see the code)' % len(p_bad))
for r in sorted(p_bad, key=lambda r: (r.get('cat') or '')):
    print('  %-18s cat=%-9s kc=%-5s na=%-5s in_expensive_list=%s' % (r['key'], r.get('cat'), r.get('kc'), r.get('na'), r['key'] in NONESS))
print('\nSodium > 400 mg/100 g and in no salty/brine classification: %d' % len(na_bad))
for r in sorted(na_bad, key=lambda r: -(r.get('na') or 0)):
    print('  %-18s cat=%-9s sodium=%s' % (r['key'], r.get('cat'), r.get('na')))
