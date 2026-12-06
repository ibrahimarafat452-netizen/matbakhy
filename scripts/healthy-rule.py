# -*- coding: utf-8 -*-
"""Healthy rule v5 - the WHO/clinical standard, per serving.

A serving is a full meal, so its ceiling is a third of the daily limit.

R1 no deep frying, and no browning eggplant, potato or bread in oil
R2 all fat counted (cheese, ghee, butter, cream, chicken skin, fatty meat, nuts,
   olives, oil): total fat <= 25 g and saturated <= 10 g per serving
R3 added sugar <= 5 g
R4 sodium <= 700 mg per serving, salt included at 390 mg sodium per gram
R5 <= 700 kcal and <= 200 g red meat per serving
R6 the core ingredients (water and spices out) must be at least 50% vegetables,
   legumes or light protein by weight - not bread, rice or pasta
R7 starch >= 50 g per serving requires fibre >= 4 g

Numbers come from scripts/library-nutrition.json (USDA FoodData Central per 100 g,
with sourced piece/cup/spoon weights). An ingredient with no value in that table
excludes the dish as missing data: unknown is never healthy.
"""
import json, re, glob, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from healthy_rule_matcher import has, canon, norm

def load_table():
    """One food table for the whole repo (main 2026-12-06).

    scripts/library-nutrition.json is the only table: library-tags.py reads it directly, and this builds the shape the
    rest of healthy-rule.py expects from it. Two tables with two sets of keys is how جرجير could be arugula in one
    script and lettuce in the other; the old scripts/nutrition-table.json is deleted and its USDA source labels were
    moved onto the matching rows here.
    """
    data = json.load(open(os.path.join(HERE, 'library-nutrition.json'), encoding='utf-8'))
    foods, units = [], {'piece': [], 'cup': [], 'tbsp': [], 'tsp': []}
    for f in data['foods']:
        match = '|'.join(f['pats'])
        row = {'match': match, 'kcal': f['kc'], 'fat': f['fat'], 'sat': f['sat'],
               'na': f['na'], 'fib': f['fib'], 'sug': f['sug']}
        if f.get('usda'):
            row['usda'] = f['usda']
        foods.append(row)
        for unit, bucket in units.items():
            if f.get(unit):
                bucket.append({'match': match, 'grams': f[unit]})
    return {'foods': foods, 'piece_grams': units['piece'], 'cup_grams': units['cup'],
            'tbsp_grams': units['tbsp'], 'tsp_grams': units['tsp']}

TABLE = load_table()
SALT_NA_PER_G = 390.0
SALT_DEFAULT_G = 5.7   # one teaspoon per pot when the recipe gives no amount
PICKLE = re.compile(r'مخلل|طرشي|طراشي|كبيس|محلول ملح|محلول مالح')
PROC_MEAT = re.compile(r'سجق|بسطرم|لانشون|هوت دوج|سوسيس|سلامي|مرقاز|نقانق|برجر|ناجتس|مورتاديلا|تيركي|تيركى|رنجه مملحه|رنجة مملحة|فسيخ|ملوحه|ملوحة')
BREAD_LINE = re.compile(r'عيش|خبز|رغيف|ارغف|فينو|توست')
SWEET_POTATO = re.compile(r'بطاطا حلو|بطاطس حلو')
# Frying oil: a litre in the pan is not a litre on the plate. Main 2026-12-05 asked for an absorption share of 10-15%;
# the top of that range is used so the number never flatters the dish (eg-095 had 375 g fat per serving).
FRY_OIL_LINE = re.compile(r'(زيت|دهن|سمن)[^+]*(للقلي|للتقلي|غزير|للتحمير|لتحمير)')
FRY_OIL_ABSORBED = 0.15
BROTH_LINE = re.compile(r'(^| )(مرق|مرقه|مرقة|شورب|شوربه|ستوك|استوك)( |$)|مرق (لحم|فراخ|دجاج|خضار|سمك)|مرقه (لحم|فراخ|دجاج|خضار|سمك)')
BROTH_FOOD = [f for f in TABLE['foods'] if 'مرقه' in f['match'].split('|')][0]
# Chicken sold by weight with the bone in: only ~60% reaches the plate (main 2026-12-05: mt-128, tb-016, tb-017; USDA whole chicken yield ~ 60%)
BONE_IN = re.compile(r'فرخه|فراخ|دجاج|افخاذ|اوراك|وراك|ديك رومي|بطه|بطة|ارنب|أرنب')
BONELESS = re.compile(r'صدور|صدر|مخلي|مخليه|غير عضم|بدون عظم|من العظم|بدون عضم|مفروم|مكعبات|شرايح|فيليه|كبد|بانيه')
BONE_IN_EDIBLE = 0.6
def u_of(it): return norm(it.get('unit') or '')
ZERO = dict(kcal=0., fat=0., sat=0., na=0., fib=0., sug=0.)
# A pattern and a name must be written the same way before they are compared: the names are normalised (ة->ه, أ/إ/آ->ا,
# ى->ي) but the table's patterns were compiled raw, so «بطاطا حلوة» never matched «بطاطا حلوه» and «بطاطا» fell through to
# the «بط» row - duck, 39.3 g fat per 100 g (nutrition review 2026-12-05).
def _pat(s):
    return re.sub(r'[أإآ]', 'ا', s).replace('ة', 'ه').replace('ى', 'ي')


def _longest_first(pat):
    # regex alternation takes the first alternative that matches, not the longest: «تون|تونه» matched «تون» (3 letters) and
    # lost the tie to «زيت» in «تونة مصفّاة من الزيت» (400 g of oil, eg-124). Longest alternative first.
    if '(' in pat or '[' in pat: return pat
    return '|'.join(sorted(pat.split('|'), key=len, reverse=True))


FOODS = [(re.compile(_longest_first(_pat(f['match']))), f) for f in TABLE['foods']]
PIECES = [(re.compile(p['match']), p) for p in TABLE['piece_grams']]
CUPS = [(re.compile(c['match']), c['grams']) for c in TABLE['cup_grams']]
TBSP = [(re.compile(t['match']), t['grams']) for t in TABLE['tbsp_grams']]
TSP = [(re.compile(t['match']), t['grams']) for t in TABLE['tsp_grams']]

WATER = re.compile(r'ثلج|ميه|ماء|مياه|مغلي|شوربه للسلق|شورب للسلق|مرقه للسلق')
SPICEY = re.compile(r'غار|روزماري|قرنفل|يانسون|زعفران|حبه البركه|لومي|لمون مجفف|فلفل حار|شطه|فلفل احمر مطحون|فلفل اسود|فلفل ابيض|كمون|كركم|قرفه|قرف|بهار|زعتر|لورا|حبهان|هيل|مستك|سماق|كاري|'
                    r'اوريجانو|نعناع ناشف|نعناع مجفف|كزبر ناشف|كزبره ناشفه|شمر|ينسون|حلبه|محلب|جوزة الطيب|'
                    r'بابريكا|شطه بودر|فانيليا|بيكنج|صودا|زنجبيل')
NONFOOD = re.compile(r'اسياخ|اعواد اسنان|اعواد خشب|خيط|قماش|ورق زبده|ورق فويل|'
                     r'الومنيوم|ألومنيوم|فويل|كيس فرن|اكياس فرن|ورق جرايد|جرايد|ورق تغليف|تغليف شفاف|اكياس|أكياس')
GARNISH = re.compile(r'للتزيين|للتقديم|لدهان|للدهان|للرش|رشه|اختياري|اختياريه|حسب الرغبه|حسب رغب|حسب العيله|حسب الحاجه')
SALTISH = re.compile(r'(^| )ملح( |$)|ملح وفلفل|ملح حسب|رشه ملح|ملحه|ملح فلفل|ملح بحذر|ملح صلص|ملح خشن|ملح ناعم')

FRY_DEEP_EXPLICIT = re.compile(r'زيت غزير|زيت للقلي|زيت يغمر|غمر في زيت|في زيت غزير|فرايدر|غمره في زيت')
FRY_DEEP = re.compile(r'زيت غزير|زيت للقلي|زيت يغمر|غمر في زيت|في زيت غزير|فرايدر|غمره في زيت|'
                      r'(اقلي|اقله|نقلي|نقله|يقلي|يقله|تقلي|تقله|هنقلي|تحمير|نحمر|يحمر|تحمر|حمّر)[^.]{0,25}زيت')  # «الثوم المحمّر فوقه ... الزيت» (a participle) is not a frying step
# norm() drops the shadda, so «حمّره» arrives as «حمره»: match the verb with its suffix
FRY_WORD = re.compile(r'حمره|حمرها|حمرهم|حمره|حمري|تحمير|محمر|يتحمر|مقلي|يقلي|اقلي|نقلي|تقلي|يتقلي|قلي')
FRY_FOOD = re.compile(r'باذنجان|بطاطس|عيش|خبز|رغيف|ارغف')
# «شوّح / حمّر في معلقة زيت» names the spoon: a sauté, not frying. The oil is still counted in R2 (main 2026-12-05: tb-007, wd-044).
SPOON = re.compile(r'ملعقه|معلقه|ملعقتين|معلقتين|ملعقتي|معلقتي|ملاعق|معالق')
FAT_WORD = re.compile(r'زيت|سمن|زبده|زبدة')

# groups for R6 / R5, matched on the ingredient name
G_VEG = re.compile(r'طماطم|بندوره|بصل|كرات|ثوم|توم|جزر|كوس|باذنجان|فلفل|خيار|ملوخي|سبانخ|بقدونس|كزبر|شبت|'
                   r'نعناع|جرجير|خس|سلق|خبيزه|رجله|بامي|كرنب|ملفوف|قرنبيط|بروكلي|كرفس|مشروم|فطر|ورق عنب|'
                   r'لفت|شلجم|بنجر|شمندر|ذره|بسله خضرا|فاصوليا خضرا|كوسه|ليمون|خرشوف|افوكادو')
G_LEGUME = re.compile(r'عدس|فول|حمص|فاصوليا|لوبيا|بسله|بسل|بازلاء|بازلا|ترمس')
G_STARCH = re.compile(r'ارز|رز|مكرون|مكرونه|شعريه|لسان عصفور|نودلز|كسكس|برغل|فريك|شوفان|تورتيلا|جلاش|بسطيل|'
                      r'بقسماط|نشا|دقيق|سمولينا|عيش|خبز|رغيف|ارغف|فينو|توست|بطاطس|بطاطا')
G_LEAN = re.compile(r'فرخ|فراخ|دجاج|صدور|اوراك|وراك|شيش|بانيه|سمك|بوري|بلطي|سلمون|ماكريل|تون|جمبري|كابوريا|سبيط|'
                    r'كاليماري|بيض|زبادي|لبن|حليب|قريش|ريكوتا|لبنه|جبن')
# «ريش» inside «جبنة قريش» / «جريش» / «زنجبيل فريش» was making cheese, cracked wheat and fresh ginger count as red meat
# (nutrition review 2026-12-05): the word has to be ريش, not the tail of another word.
G_RED = re.compile(r'لحم|كفته|بتلو|ضاني|بقري|ستيك|(?<![جقف])ريش|كبده|كبد|كوارع|ممبار|عكاوي')


# a size word never names a food: «كبار» is listed by olives, so «بيض كبار» was read as olives (main 2026-12-06)
SIZE_WORD = {'كبار', 'كبير', 'كبيره', 'صغير', 'صغيره', 'وسط'}

def food(name):
    """Longest matching pattern wins, on whole words of the normalised name.

    The name is normalised the same way the patterns are (ة -> ه, أ -> ا) and a pattern that sits inside a longer word is
    not a match: «طحينة» was flour because «طحين» sat inside it, and «خل ابيض» was eggs because «بيض» sat inside «ابيض»
    (main 2026-12-06). «فلفل اسود» still beats «فلفل» and «بطاطس» still beats «بط».
    """
    n = _pat(name)
    best = None; best_len = -1
    for pat, f in FOODS:
        for m in pat.finditer(n):
            s, e = m.span()
            if s > 0 and n[s - 1] != ' ': continue
            if e < len(n) and n[e] != ' ': continue
            hit = m.group(0)
            if hit in SIZE_WORD: continue
            if e - s > best_len:
                best, best_len = f, e - s
    return best


def piece_grams(name):
    for pat, p in PIECES:
        if pat.search(name): return p
    return None


def spoon(table, name):
    for pat, g in table:
        if pat.search(name): return g
    return None


def grams(it, name):
    """Edible grams for one ingredient line, or None when it cannot be known."""
    q = it.get('quantity'); u = norm(it.get('unit') or '')
    if q in (None, '', 0): return None
    try: q = float(q)
    except Exception: return None
    if u in ('kg', 'kilo', 'كيلو'): return q * 1000.0
    if u == 'g': return q
    if u in ('l', 'liter', 'لتر'): return q * 1000.0
    if u == 'ml': return q
    if u == 'clove': return q * 3.0
    if u == 'can': return q * 400.0
    if u == 'bunch': return q * 30.0
    if u == 'handful': return q * 25.0
    if u == 'pinch': return q * 0.5
    if u == 'slice': return q * 30.0
    if u == 'tbsp': return q * (spoon(TBSP, name) or 15.0)
    if u == 'tsp': return q * (spoon(TSP, name) or 2.5)
    if u == 'cup': return q * (spoon(CUPS, name) or 240.0)
    if u in ('piece', ''):
        p = piece_grams(name)
        if p: return q * p['grams'] * p.get('edible', 1.0)
        return None
    return None


def judge(d):
    rec = d['recipe']; flags = []
    name = rec.get('name') or d.get('name') or ''
    srv = rec.get('servings') or 0
    if not srv or srv < 1: srv = 4; flags.append('servings مفقود')
    tot = dict(ZERO); grp = dict(veg=0., legume=0., starch=0., lean=0., red=0.)
    res_proc = []
    core = 0.0
    r7_starch = 0.0   # starch the R7 fibre check still counts (soup potato is veg for R6 only)
    missing = []
    ings = rec.get('ingredients') or []
    if not ings: flags.append('مفيش مكونات')
    for it in ings:
        n = norm(it.get('name') or '')
        if NONFOOD.search(n): continue
        g = grams(it, n)
        if SALTISH.search(n) and not re.search(r'مملح|مخلل', n):
            if g is None:
                # no amount written: the sodium is unconfirmed, never an invented spoonful (main 2026-12-05)
                if 'sodium_unconfirmed' not in flags: flags.append('sodium_unconfirmed')
                continue
            tot['na'] += g * SALT_NA_PER_G
            continue
        if PROC_MEAT.search(n) and not BREAD_LINE.search(n):   # «خبز برجر» / «عيش هوت دوج» is bread, not a processed meat
            res_proc.append(it.get('name'))
        if WATER.search(n) and g is not None: continue   # water carries no nutrition, whatever spice it was boiled with (eg-041: 2 l of boiling water read as 2 kg of cardamom, 111 g fibre)
        # a bracketed alternative names a cut or a swap («لحمة ناعمة (فلتو أو موزة)»: موزة is a beef cut, not a banana): match the
        # words outside the brackets first
        f = food(norm(re.sub(r'\([^)]*\)', ' ', it.get('name') or ''))) or food(n)
        if BROTH_LINE.search(n) and not PROC_MEAT.search(n):
            # «مرقة لحم / مرق فراخ» is a stock, not the meat it was cooked from: stock nutrition, and it is liquid, not core weight
            f = BROTH_FOOD
            if g is not None:
                for k in tot: tot[k] += g * f[k] / 100.0
                continue
        if f is None:
            if g is None: missing.append(n)
            continue
        if g is None:
            if WATER.search(n) or SPICEY.search(n) or GARNISH.search(n):
                g = 0.0
            else:
                missing.append(n); continue
        if BONE_IN.search(n) and not BONELESS.search(n) and u_of(it) in ('kg', 'kilo', 'كيلو', 'g'): g *= BONE_IN_EDIBLE   # a kilo of bird is ~60% meat
        if FRY_OIL_LINE.search(n): g *= FRY_OIL_ABSORBED   # only the absorbed share of frying oil reaches the plate
        for k in tot: tot[k] += g * f[k] / 100.0
        if WATER.search(n) or SPICEY.search(n): continue
        core += g
        pp = g
        if SWEET_POTATO.search(n): grp['veg'] += pp   # a starchy vegetable, not a refined starch (main 2026-12-05: tb-103)
        elif rec.get('dishType') == 'soup' and re.search(r'بطاطس', n): grp['veg'] += pp; r7_starch += pp   # the potato of a vegetable soup is its vegetable (main 2026-12-05: gl-007)
        elif G_STARCH.search(n):  grp['starch'] += pp
        elif G_LEGUME.search(n): grp['legume'] += pp
        elif G_RED.search(n):    grp['red'] += pp
        elif G_LEAN.search(n):   grp['lean'] += pp
        elif G_VEG.search(n):    grp['veg'] += pp
    per = {k: round(v / srv, 1) for k, v in tot.items()}
    steps = norm(' '.join(s.get('instruction', '') for s in (rec.get('steps') or [])))
    res = dict(metrics=per, core=round(core, 1), grams={k: round(v / srv, 1) for k, v in grp.items()},
               servings=srv, dishType=rec.get('dishType'), missing=missing, flags=flags)
    def fail(code, txt): res.update(verdict='مش صحي', code=code, reason=txt); return res
    if rec.get('dishType') in ('dessert', 'pastry'): return fail('R6', 'حلويات/معجنات')
    if rec.get('dishType') == 'fried':               return fail('R1', 'طبق مقلي')
    if d.get('id') in JUDGMENT_OUT:
        return fail('judgment', 'مراجعة بالعين: ' + JUDGMENT_OUT[d['id']])
    if res_proc:                                     return fail('R5', 'لحوم مصنعة: ' + ', '.join(res_proc[:2]))
    # A cured dish (فسيخ، ملوحة، مخلل): its salt is a curing agent, not a seasoning - the recipe's sodium cannot be
    # computed from its lines, so it is unknown, and unknown is never healthy (2026-12-05: eg-561 فسيخ وملوحة cleared
    # every threshold the moment its packaging line stopped blocking it).
    if d.get('curingDays'):
        return fail('data', 'طبق متسقّي أو مملّح: صوديومه مش قابل للحساب من الوصفة')
    if PICKLE.search(name) or any(PICKLE.search(i.get('name') or '') for i in ings):
        return fail('data', 'مخلل أو محلول ملح: صوديومه مش قابل للحساب من الوصفة')
    # Clause level, so a garnish fried in one clause cannot condemn bread named in the next,
    # and with bracketed alternatives removed: «(أو اقليها)» is not the method the recipe uses.
    clauses = []
    for s in (rec.get('steps') or []):
        t = re.sub(r'\([^)]*\)', ' ', norm(s.get('instruction', '')))
        clauses += [c for c in re.split(r'[.،؛]', t) if c.strip()]
    fat_g = 0.0
    for i in ings:
        ni = norm(i.get('name') or '')
        if FAT_WORD.search(ni) and not SALTISH.search(ni) and not FRY_OIL_LINE.search(ni): fat_g += grams(i, ni) or 0.0
    # main 2026-12-05: a dish with at most 3 tablespoons of oil in all and 3+ servings browns in a sauté, not a fry
    sauteed = srv >= 3 and fat_g <= 3 * 13.5
    browned = [c for c in clauses if FRY_WORD.search(c) and FRY_FOOD.search(c) and FAT_WORD.search(c) and not SPOON.search(c) and not sauteed]
    deep_hit = any(FRY_DEEP.search(c) and not (SPOON.search(c) and not FRY_DEEP_EXPLICIT.search(c)) for c in clauses)
    # «أرز مقلي» is fried rice, stirred in a spoon of oil, not a fried dish (main 2026-12-05: wd-043)
    # A frying-oil line of more than ~100 g (half a cup) is a pan of oil: the dish is fried even when the step says «حمّر»
    pan_oil = [it for it in ings if FRY_OIL_LINE.search(norm(it.get('name') or '')) and (grams(it, norm(it.get('name') or '')) or 0) > 100]
    if pan_oil or deep_hit or browned or has(re.sub('ارز مقلي', 'ارز', norm(name)), 'مقلي|بانيه|فرايد') \
       or any(has(i.get('name') or '', 'مقلي|بانيه') and not GARNISH.search(norm(i.get('name') or '')) for i in ings):
        return fail('R1', 'قلي أو تحمير في زيت' + (' — ' + browned[0][:60] if browned else ''))
    if missing: return fail('data', 'ناقص بيانات: ' + ', '.join(missing[:4]))
    if per['fat'] > 25:    return fail('R2', 'الدهن الكلي %sجم للفرد' % per['fat'])
    if per['sat'] > 10:    return fail('R2', 'الدهن المشبع %sجم للفرد' % per['sat'])
    if per['sug'] > 5:     return fail('R3', 'سكر مضاف %sجم' % per['sug'])
    if per['na'] > 700:    return fail('R4', 'صوديوم %sمج للفرد' % round(per['na']))
    if per['kcal'] > 700:  return fail('R5', '%s سعرة للفرد' % round(per['kcal']))
    if grp['red'] / srv > 200: return fail('R5', 'لحمة حمرا %sجم للفرد' % round(grp['red'] / srv))
    if not core: return fail('data', 'مفيش وزن صافي')
    share = (grp['veg'] + grp['legume'] + grp['lean']) / core
    if share < 0.5:
        return fail('R6', 'الخضار والبقول والبروتين %s%% من الوزن' % round(share * 100))
    if (grp['starch'] + r7_starch) / srv >= 50 and per['fib'] < 4:
        return fail('R7', 'نشويات %sجم وفايبر %sجم' % (round((grp['starch'] + r7_starch) / srv), per['fib']))
    if 'sodium_unconfirmed' in flags:   # unknown is never healthy: a salt line with no amount leaves R4 unconfirmed
        return fail('data', 'ملح بلا كمية: الصوديوم غير مؤكد')
    res.update(verdict='صحي', code='ok',
               reason='خضار+بقول+بروتين %s%% من الوزن، دهن %sجم، صوديوم %sمج' % (round(share * 100), per['fat'], round(per['na'])))
    return res


# The owner's eye review of 2026-12-05, after the rule produced its set. These
# four clear every threshold but are not a healthy meal in a nutritionist's
# reading; the reason is written here so the list is auditable, not hidden.
JUDGMENT_OUT = {
    'eg-046': 'مكرونة بالصلصة: 500جم مكرونة على 4 أفراد وصلصة طماطم بس — مفيش بروتين ولا خضار',
    'eg-066': 'كشري بالجمبري: رز + مكرونة + شعرية، تلات نشويات في طبق',
    'tb-036': 'رز باللبن والخضار: رز ولبن، الخضار رمزية',
    'eg-579': 'شوربة شعرية: شعرية مقلية في زبدة ومرق، مفيش خضار ولا بروتين',
}

ROOT = os.path.dirname(HERE)
DISH_DIR = os.path.join(ROOT, 'public', 'library', 'dish')


def run():
    rows = []
    for f in sorted(glob.glob(os.path.join(DISH_DIR, '*.json'))):
        d = json.load(open(f, encoding='utf-8')); j = judge(d); r = d['recipe']
        row = dict(j); row.update(id=d['id'], name=r.get('name'), cuisine=d.get('cuisine')); rows.append(row)
    return rows


if __name__ == '__main__':
    rows = run()
    if '--json' in sys.argv:
        json.dump(rows, sys.stdout, ensure_ascii=False); sys.stdout.write('\n'); sys.exit(0)
    from collections import Counter
    H = [r for r in rows if r['verdict'] == 'صحي']
    print('total', len(rows), 'صحي', len(H), 'مش صحي', len(rows) - len(H))
    print(Counter(r['code'] for r in rows).most_common())
    if '--missing' in sys.argv:
        miss = Counter()
        for r in rows:
            for m in r.get('missing') or []: miss[m] += 1
        for m, k in miss.most_common(): print(f'  {k:4} {m}')
