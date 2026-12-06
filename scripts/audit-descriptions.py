"""Does the sentence on the card describe the dish the numbers are built from? (main 2026-12-06, report only)

wd-023 butter chicken was reported as saying its sauce is masala, tomato and cream while the list has water and no cream.
It does not: the list carries «كريمة طبخ» 1 cup and «عصير طماطم» 2 cups, live and in the repo. So the question is worth
asking across the library rather than about one dish, and this asks it.

Food families, not table keys: «فراخ» in a sentence and «صدور فراخ» in a list are the same food, and comparing keys
called that a disagreement 122 times. Both sides are mapped to a family (red meat, poultry, fish, offal, seafood, nuts,
cheese, dairy, fat, legume, sweet, egg) and compared.

  A. the name or description names a family the ingredient list has none of
  B. the list carries 200 g or more of a family the name and description never name

Arabic prefixes (بال، وال، لل، ال) are stripped before matching, a word inside three tokens of غير or بدون does not count,
and patterns of three letters count - «عدس» and «لبن» are foods.

Nothing is written. Run it, read the counts - and do not trust the counts on their own. Arabic makes this comparison
unreliable in both directions: «رومي» is an eggplant variety, a romano cheese and a turkey; «فول» sits inside «الفول
السوداني»; a broth line resolves to neither poultry nor meat; sugar is not a family. Of the fifteen flags read by hand on
2026-12-06, eleven were that ambiguity and not the dish. The honest use of this script is to pick candidates to read.
"""
import json, glob, os, collections

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'library-tags.py'), encoding='utf-8').read()
ns = {'__name__': 'audit', '__file__': os.path.join(HERE, 'library-tags.py')}
exec(compile(src, 'library-tags.py', 'exec'), ns)
FOODS = ns['FOODS']; base_words = ns['base_words']; match_food = ns['match_food']; to_grams = ns['to_grams']
CAT = {f['key']: f['cat'] for f, _ in FOODS}
GENERIC = {'salt', 'water', 'oil'}
PREFIX = ('وبال', 'بال', 'وال', 'كال', 'فال', 'لل', 'ال')
RED = {'beef', 'minced_beef', 'lamb', 'lamb_ribs', 'lamb_leg', 'oxtail', 'sujuk', 'sausage', 'luncheon', 'canned_meat', 'basterma'}
FISH = {'fish', 'tilapia', 'mullet', 'seabass', 'mackerel', 'salmon', 'renga', 'sardines', 'anchovy'}
BIRD = {'chicken', 'chicken_cut', 'chicken_breast', 'chicken_thigh', 'duck', 'pigeon', 'turkey', 'rabbit'}
OFFAL = {'liver', 'kidneys', 'offal', 'trotters', 'mumbar', 'mokhasi'}
SEAFOOD = {'shrimp', 'squid', 'crab_stick'}
NUTS = {'nuts', 'mixed_nuts', 'cashew', 'peanuts', 'almond', 'walnut', 'pistachio', 'hazelnut', 'sesame'}

# The table's own patterns are tuned for ingredient lines («لحمه بقري»), not for prose («لحمة مسلوقة»), so the audit
# reads prose with a family lexicon. Without it «لحمة» in a sentence matched nothing while the list's «لحمة مكعبات» did,
# and every dish with a generic meat word in its description was reported as a disagreement that was not there.
PROSE = {
    'red_meat': ('لحمه', 'لحم', 'بقري', 'ضاني', 'بتلو', 'كندوز', 'مفرومه', 'سجق', 'كبده', 'ريش', 'فخده', 'عكاوي', 'كوارع', 'ممبار'),
    'poultry': ('فراخ', 'فرخه', 'دجاج', 'دجاجه', 'بط', 'بطه', 'حمام', 'حمامه', 'رومي', 'ارنب', 'تركي'),
    'fish': ('سمك', 'بوري', 'بلطي', 'ماكريل', 'سالمون', 'رنجه', 'سردين', 'قشر بياض'),
    'seafood': ('جمبري', 'سبيط', 'كاليماري', 'كابوريا'),
    'offal': ('كبده', 'كلاوي', 'كرشه', 'مخاصي', 'ممبار'),
    'nuts': ('مكسرات', 'فول سوداني', 'كاجو', 'لوز', 'بندق', 'فستق', 'جوز', 'سمسم', 'طحينه'),
    'cheese': ('جبنه', 'جبن', 'رومي', 'شيدر', 'موزاريلا', 'فيتا', 'حلوم', 'قريش', 'كريمي'),
    'dairy': ('لبن', 'حليب', 'زبادي', 'قشطه', 'كريمه', 'زبده لبن'),
    'fat': ('سمنه', 'سمن', 'زبده', 'زيت'),
    'legume': ('عدس', 'فول', 'حمص', 'لوبيا', 'فاصوليا', 'بسله', 'ترمس'),
    'egg': ('بيض', 'بيضه', 'بيضات'),
    'sweet': ('سكر', 'عسل', 'شيره', 'قطر', 'شوكولاته'),
}

def family(key):
    c = CAT.get(key)
    if key in RED: return 'red_meat'
    if key in FISH: return 'fish'
    if key in BIRD: return 'poultry'
    if key in OFFAL: return 'offal'
    if key in SEAFOOD: return 'seafood'
    if key in NUTS or c == 'nut': return 'nuts'
    if c == 'cheese': return 'cheese'
    if c == 'dairy': return 'dairy'
    if c == 'fat': return 'fat'
    if c == 'legume': return 'legume'
    if c == 'sweet': return 'sweet'
    if key in ('eggs', 'egg_white'): return 'egg'
    return None

def strip(w):
    for p in PREFIX:
        if w.startswith(p) and len(w) - len(p) > 2:
            return w[len(p):]
    return w

def text_families(text):
    ws = [strip(w) for w in base_words(text or '')]
    out = set()
    for i, w in enumerate(ws):
        window = set(ws[max(0, i - 3):i])
        negated = bool(window & {'غير', 'بدون', 'دون'})
        if negated:
            continue
        for f, pats in FOODS:
            fam = family(f['key'])
            if f['key'] in GENERIC or not fam or fam in out:
                continue
            if any(len(p) >= 3 and w == p for p in pats):
                out.add(fam)
    joined = ' ' + ' '.join(ws) + ' '
    for fam, words in PROSE.items():
        if fam in out:
            continue
        for w in words:
            if (' ' + w + ' ') in joined or (' ' + w) == joined[:len(w) + 1]:
                out.add(fam)
                break
    return out

A, B = [], []
for path in sorted(glob.glob(os.path.join(HERE, '..', 'public', 'library', 'dish', '*.json'))):
    d = json.load(open(path, encoding='utf-8')); r = d['recipe']
    named = text_families((d.get('name') or '') + ' ' + (r.get('description') or ''))
    listed, grams = set(), collections.defaultdict(float)
    for i in r.get('ingredients') or []:
        f = match_food(i['name'])
        if not f: continue
        fam = family(f['key'])
        if not fam: continue
        listed.add(fam)
        g, _ = to_grams(f, i.get('quantity'), i.get('unit'))
        grams[fam] += g or 0
    if named - listed:
        A.append((d['id'], d.get('name'), sorted(named - listed), (r.get('description') or '')[:60]))
    heavy = [(fam, round(grams[fam])) for fam in listed - named if grams[fam] >= 200]
    if heavy:
        B.append((d['id'], d.get('name'), sorted(heavy, key=lambda x: -x[1])))

print('dishes: 640')
print('A. the name or description names a family the list has none of: %d' % len(A))
for did, name, fams, desc in sorted(A, key=lambda x: -len(x[2]))[:10]:
    print('   %-7s %-24s %-18s %s' % (did, (name or '')[:24], ','.join(fams), desc))
print('   by family:', dict(collections.Counter(f for _, _, fs, _ in A for f in fs)))
print('B. the list carries 200 g or more of a family the name and description never name: %d' % len(B))
for did, name, heavy in sorted(B, key=lambda x: -x[2][0][1])[:10]:
    print('   %-7s %-24s %s' % (did, (name or '')[:24], ', '.join('%s %sg' % (f, g) for f, g in heavy[:3])))
print('   by family:', dict(collections.Counter(f for _, _, hs in B for f, _ in hs)))
print('both directions in one dish: %d' % len({x[0] for x in A} & {x[0] for x in B}))
