#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Derive the healthy / economy preference tags for every library dish from the dish data itself.

Usage:
    python3 scripts/library-tags.py                 # write public/library/tags.json + report
    python3 scripts/library-tags.py --check         # exit 1 if any dish has no verdict
    python3 scripts/library-tags.py --report out.csv

Rules (owner-approved 2026-12-05, via main). Every verdict is per SERVING, computed from the dish's
own ingredient lines and quantities. Anything the table cannot price fails closed: unknown ingredient,
unknown unit, or a missing quantity means healthy = false with the reason saying so. No threshold is
ever relaxed to raise the count.

صحي is false when any of these holds:
  - the steps fry or shallow-fry the dish (قلي / زيت غزير)
  - fat > 25 g, saturated fat > 10 g, sodium > 700 mg, added sugar > 5 g, calories > 700
  - starch weight > vegetable weight (a starch dish, not a vegetable dish)
  - (vegetable + legume + protein) < 50% of the dish's weight
  - no protein or legume source of at least 20 g per serving (a side is not a meal)
  - the record is a side (kind = side, or dishType = side)
  - an ingredient, a unit or a quantity is unknown

اقتصادي is false when any of these holds:
  - an expensive essential protein (meat, minced, liver, lamb, chicken, fish, shrimp, squid, herring,
    fesikh, basterma, sausage, duck, pigeon, rabbit) is over 100 g per serving
  - an expensive non-essential ingredient is present at all: nuts, cream / قشطة, imported cheese
    (رومي, بارميزان, شيدر, موتزاريلا, cream cheese)

The runtime half (a protein the cook already has must not count against him) is NOT in this file:
it is described in TAGS-WIRING-NOTE.md and belongs in functions/_lib/library.ts.
"""
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DISH_DIR = os.path.join(ROOT, 'public', 'library', 'dish')
INDEX = os.path.join(ROOT, 'public', 'library', 'index.json')
NUTRITION = os.path.join(ROOT, 'scripts', 'library-nutrition.json')
COND_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'library-conditions.json')
OUT = os.path.join(ROOT, 'public', 'library', 'tags.json')
# the "healthy with a catch" sentences, migrated out of the UI map (src/ui/components/recipe/healthyConditions.ts) so the
# data carries them. Any entry whose id is not in the library stays in the UI map as legacy and is reported below.
CONDITIONS = json.load(open(COND_PATH, encoding='utf-8')) if os.path.exists(COND_PATH) else {}
# main 2026-12-06: اقتصادية is the cost rule now - 30 EGP a portion, one named constant, and a dish whose price is mostly
# a defaulted weight does not get it. The cost comes from scripts/dish-cost.mjs through scripts/dish-costs.json, so the
# price lives in one implementation instead of a second one written in Python.
ECONOMY_RULE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'economy-rule.json'), encoding='utf-8'))
COSTS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dish-costs.json')
COSTS = json.load(open(COSTS_PATH, encoding='utf-8')) if os.path.exists(COSTS_PATH) else {}
# main 2026-12-06: a safety note (allergy, illness, pregnancy) is not nutrition advice and must never be deleted by a
# verdict. It lives in its own file and its own field, it is emitted whatever صحي says, and the app renders it always.
SAFETY_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'library-safety-notes.json')
SAFETY = json.load(open(SAFETY_PATH, encoding='utf-8')) if os.path.exists(SAFETY_PATH) else {}
# main 2026-12-06: v3 is the healthy rule the owner approved (15 healthy / 346 healthy with a condition / 279 not). The
# verdict and the condition sentence come from scripts/healthy-tags-v3.json, which carries the criteria block with its
# sources too (docs/healthy-criteria-v3.csv is the human copy), so this script copies the reviewed verdict instead of
# recomputing it and the two cannot drift.
V3_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'healthy-tags-v3.json')
V3 = json.load(open(V3_PATH, encoding='utf-8')) if os.path.exists(V3_PATH) else None
V3_BY_ID = {d['id']: d for d in (V3 or {}).get('dishes', [])}

# ---------------------------------------------------------------- text
def norm(s):
    s = unicodedata.normalize('NFKC', s or '')
    s = re.sub(r'[\u064B-\u0652\u0670\u0640]', '', s)
    s = s.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ى', 'ي').replace('ة', 'ه')
    s = re.sub(r'[^\w\s\u0600-\u06FF]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()

# words that describe how an ingredient is cut or served, never what it is
QUAL = {
    'مفروم', 'مفرومه', 'مهروس', 'مهروسه', 'مطحون', 'مطحونه', 'مبشور', 'مبشوره', 'مقطع', 'مقطعه',
    'مكعبات', 'شرايح', 'شرائح', 'خضره', 'ناشف', 'ناشفه', 'مجمد', 'مجمدء', 'مسلوق', 'مسلوقه',
    'طازج', 'طازجه', 'صغير', 'صغيره', 'كبير', 'كبيره', 'متوسط', 'متوسطه',
    'للقلي', 'غزير', 'للتزيين', 'للتقديم', 'اختياري', 'اختياريه', 'حسب', 'الرغبه', 'او', 'و',
    'الي', 'علي', 'في', 'مع', 'بدون', 'قليل', 'قليله', 'الدسم', 'كامل', 'الملح', 'الطعم',
    'مغسول', 'منقوع', 'مصفى', 'متصفي', 'مقشر', 'مقشره', 'طويل', 'طويله', 'رفيع', 'رفيعه',
    'مثلج', 'سخن', 'سخنه', 'بارد', 'بارده', 'دافئ', 'دافيه', 'مغلي', 'مغليه', 'محمص', 'محمصه',
    'مشوي', 'مشويه', 'مقطع', 'صحيح', 'صحيحه', 'مطحون', 'مجروش', 'مجروشه', 'بودره', 'جاهز',
    'جاهزه', 'منزوع', 'مخلي', 'مخليه', 'نص', 'نصين', 'الوان', 'الوانه',
}

def base_words(name):
    """The ingredient's own words with the cut/style words removed.

    «قطع» and «معلب» stay: they are not style words. A cut changes the weight (six pieces of cut chicken is one
    bird, not six) and a tin changes the sodium (canned foul is 350 mg/100 g, dried foul 5), so the table needs to
    see both to pick the right row.
    """
    n = norm(name)
    n = re.sub(r'\([^)]*\)', ' ', n)
    ws = [w for w in n.split(' ') if w and w not in QUAL and len(w) > 1]
    return ws

# ---------------------------------------------------------------- table
def load_table():
    data = json.load(open(NUTRITION, encoding='utf-8'))
    foods = []
    for f in data['foods']:
        pats = sorted({norm(p) for p in f['pats']}, key=len, reverse=True)
        foods.append((f, pats))
    return foods

# A bird sold by weight still has its bones in it: only ~60% reaches the plate. Same rule, same number as
# scripts/healthy-rule.py (BONE_IN / BONELESS / BONE_IN_EDIBLE), so the two paths cannot disagree on the same dish.
# main 2026-12-06: the bone yield is a bug, not a judgement call - the dish does not care which script reads it.
BONE_IN = re.compile(r'فرخه|فراخ|دجاج|افخاذ|اوراك|وراك|ديك رومي|بطه|بطة|ارنب|أرنب')
BONELESS = re.compile(r'صدور|صدر|مخلي|مخليه|غير عضم|بدون عظم|من العظم|بدون عضم|مفروم|مكعبات|شرايح|فيليه|كبد|بانيه')
BONE_IN_KEYS = {'chicken', 'chicken_cut', 'chicken_thigh', 'duck', 'pigeon', 'rabbit', 'turkey'}
BONE_IN_EDIBLE = 0.6
# main 2026-12-06: a whole turkey yields less than a chicken does - 4 kg dressed bird, 1880 g of cooked meat without skin,
# 47% (USDA Food Buying Guide whole-turkey yield, cross-checked against USDA's 29% bone / 71% roast retention). The row's
# per-100 g figures are meat-only (USDA 171481), so the yield and the row now agree instead of counting bone as meat.
EDIBLE_BY_KEY = {'turkey': 0.47,
                 # main 2026-12-06, USDA Food Buying Guide Section 1, each paired with the row that measures the same food:
                 # the lamb rows are cooked, so they take the cooked yields; the duck row is meat and skin cooked, so it
                 # takes 38% and not the 30% skinless figure. A yield next to a row that measures a different food is the
                 # pigeon mistake in a new coat.
                 'lamb_ribs': 0.46,   # eg-546: 1 kg chops -> 460 g
                 'lamb_leg': 0.61,    # eg-547: 2 kg leg -> 1220 g
                 'duck': 0.38,        # eg-040: 2 kg whole duck -> 760 g
                 'rabbit': 0.85}      # eg-012: 1.5 kg rabbit -> 1275 g
# bone-in beef and lamb that is not a key of its own (ar-020, ar-023: «لحمة بالعضم»)
EDIBLE_BY_NAME = (re.compile(r'بالعضم|بالعظم'), 0.54)
# Deliberately left gross, and this is a written limitation, not an oversight (main 2026-12-06):
#   eg-052 سمك بوري  - a whole fish's bones are eaten around, not deducted
#   eg-042 عكاوي      - the edible part is marrow and cartilage, and no source gives an honest percentage
#   eg-555 كوارع      - same as عكاوي
# Frying oil: only what the food actually absorbs enters it (scripts/healthy-rule.py FRY_OIL_ABSORBED, main 2026-12-06).
FRY_OIL_ABSORBED = 0.15

FOODS = load_table()

def match_food(name):
    """Longest pattern that appears as whole words inside the ingredient name.

    Same-length patterns are settled by position: the word the line starts with wins, so «ثوم مهروسة بشوية ملح»
    is garlic and not salt, and «بصل مقطع في ملح» is onion. Before, the winner was whichever entry came first in
    the table, which is how a line could be read as salt because of its last word.
    """
    ws = base_words(name)
    if not ws:
        return None
    joined = ' ' + ' '.join(ws) + ' '
    # a salt line is salt only when salt IS the ingredient: «2 cup مرقة فراخ خفيفة الملح» is broth, «بصل مقطوع
    # ينقع في ملح وخل» is onion, «زيت نباتي وملح» is oil. So salt is matched only when nothing else in the line does.
    best = None
    for food, pats in FOODS:
        if food['key'] == 'salt':
            continue
        for p in pats:
            at = joined.find(' ' + p + ' ')
            if at < 0 and (' ' + p) == joined[:len(p) + 1]:
                at = 0
            if at < 0:
                continue
            cand = (len(p), -at)
            if best is None or cand > best[1]:
                best = (food, cand)
            break
    if best:
        return best[0]
    for food, pats in FOODS:
        if food['key'] != 'salt':
            continue
        for p in pats:
            if ' ' + p + ' ' in joined or (' ' + p) == joined[:len(p) + 1]:
                return food
    return None

# ---------------------------------------------------------------- units
ML = {'tsp': 5.0, 'tbsp': 15.0, 'cup': 240.0, 'ml': 1.0, 'l': 1000.0, 'pinch': 0.3, 'handful': 30.0}
GRAMS = {'g': 1.0, 'kg': 1000.0, 'gram': 1.0, 'جرام': 1.0, 'كيلو': 1000.0}

def to_grams(food, qty, unit):
    """(grams, None) or (None, reason)."""
    if qty is None:
        return None, 'quantity missing'
    u = (unit or '').strip().lower()
    if u in GRAMS:
        return qty * GRAMS[u], None
    if u in ML:
        return qty * ML[u] * float(food.get('dens', 1.0)), None
    if u in ('piece', 'pieces', 'clove', 'cloves', 'bunch', 'can', 'cans', 'leaf', 'leaves', 'pod', 'stick', 'slice', 'slices', 'pinch', 'handful'):
        per = food.get(u.rstrip('s')) or food.get(u) or (food.get('piece') if u.rstrip('s') == 'piece' else None)
        if not per:
            return None, 'no weight for unit %r' % u
        return qty * float(per), None
    if u == '':
        return None, 'unit missing'
    return None, 'unknown unit %r' % u

# ---------------------------------------------------------------- nutrition
PROTEIN_KEYS = {'beef', 'liver', 'chicken', 'chicken_cut', 'chicken_thigh', 'chicken_breast', 'duck', 'pigeon', 'rabbit', 'fish', 'shrimp', 'squid', 'halloumi',
                'sausage', 'tuna_can', 'eggs', 'egg_white', 'offal', 'canned_meat', 'fesikh', 'basterma',
                # main 2026-12-06: the table grew species and cuts of their own, and each one that was not named here counted
                # as nothing - a dish of salmon or minced beef read as having no protein source at all. Dairy stays out on
                # purpose: a rice pudding must not clear a protein floor.
                'minced_beef', 'lamb', 'lamb_ribs', 'lamb_leg', 'oxtail', 'trotters', 'mumbar', 'mokhasi', 'kidneys',
                'turkey', 'crab_stick', 'renga', 'sardines', 'tilapia', 'mullet', 'seabass', 'mackerel', 'salmon',
                'luncheon', 'sujuk'}
# owner 2026-12-06 (via main): the final expensive essential protein list - لحمة، كبدة، فراخ، بط، حمام، أرنب، سمك
# (the whole fish family, one key), جمبري، كاليماري، سجق، فسيخ، بسطرمة. لحمة معلبة (canned_meat) and أحشاء (offal) came off it.
ESSENTIAL_EXPENSIVE = {'beef', 'liver', 'chicken', 'chicken_cut', 'chicken_thigh', 'chicken_breast', 'duck', 'pigeon', 'rabbit', 'fish', 'shrimp', 'squid',
                       'sausage', 'fesikh', 'basterma'}
NONESSENTIAL_EXPENSIVE = {'nuts', 'cream', 'romi_cheese', 'cheddar', 'mozzarella', 'cream_cheese', 'chocolate', 'sesame',
                          # main 2026-12-06: the two cheeses that went into the table without a category. A dish whose main
                          # ingredient is halloumi cannot say «no imported cheese», and «essential protein 0 g» for 50 g of
                          # halloumi reads as if the dish has no protein at all.
                          'halloumi', 'feta', 'white_cheese', 'cottage_cheese'}
LEGUME_KEYS = {'fava', 'lentils', 'chickpeas', 'white_beans', 'red_beans', 'black_beans', 'cowpeas', 'green_fava', 'bisara',
               'fava_canned', 'chickpeas_canned'}  # the tinned ones are the same legume, drained
VEG_CATS = {'vegetable'}
STARCH_CATS = {'starch'}
SIDE_TYPES = {'side'}

FRY = re.compile(r'^(?:و|ف)?(?:ن|ت|ي|ا|و)?قلي(?:ه|ها|هم|هما|ه)?$')
# only the oil phrases are matched as substrings; every verb is matched as a whole token, so «تقليب» (stirring)
# is never read as «تقلي» (frying)
FRY_PHRASES = ('زيت غزير', 'غزير للقلي', 'زيت للقلي', 'قلي عميق', 'غمر الزيت')

AROMATIC = {'onion', 'garlic'}          # the base a stew starts with, never the thing being fried
NOT_SOLID = {'fat', 'water', 'sugar'}   # a frying medium or a liquid is not what is being fried
DEEP_FRY = ('زيت غزير', 'غمر الزيت', 'قلي عميق', 'زيت للقلي', 'زيت غزير للقلي')

def fried(steps, foods_in_dish):
    """A fry step counts unless everything it touches is an aromatic base (onion, garlic, spice, herb)."""
    for s in steps:
        text = norm(s.get('instruction') or '')
        hit = None
        for tok in text.split(' '):
            if FRY.match(tok):
                hit = tok
                break
        if not hit:
            for p in FRY_PHRASES:
                if p in text:
                    hit = p
                    break
        if not hit:
            continue
        if any(p in text for p in DEEP_FRY):
            return hit + ' in deep oil'
        touched = [f for f, _ in foods_in_dish if any(p in text for p in _)]
        solids = [f for f in touched if f['cat'] not in NOT_SOLID and f['key'] not in AROMATIC]
        if not solids:
            return hit                        # only the oil is named: the dish itself goes into it
        if any(f['cat'] not in ('spice', 'pantry') for f in solids):
            return hit                        # something solid is fried, not just the onion base
    return None

# Pickles are salted in brine and the brine is poured away (main 2026-12-06). The sodium of a pickle comes from the
# pickled vegetable, not from the tablespoons of salt that went into the jar.
PICKLE_DISH = re.compile(r'مخلل|طرشي|طراشي|كبيس|مكدوس')
# main 2026-12-06: the pickled things, in their own classification. Their sodium is curing, not a salt line, and breads and
# condiments deliberately stay out of it: a fino roll reading 500 mg is true and stays true.
BRINE_KEYS = {'pickled_lemon', 'pickled_turnip', 'pickled_cucumber', 'capers', 'torshi', 'kimchi', 'pickles',
              'pickled_veg', 'sauerkraut', 'olives', 'renga', 'sardines', 'anchovy'}

def verdict(dish, index_row):
    r = dish.get('recipe') or {}
    servings = r.get('servings') or 0
    lines = r.get('ingredients') or []
    out = {'healthy': False, 'healthyReason': '', 'economy': False, 'economyReason': '', 'essG': {}, 'nonEssG': {}, 'quick': False, 'min': None, 'pg': 0}
    if servings <= 0:
        out['healthyReason'] = 'servings missing'
        out['economyReason'] = 'servings missing'
        return out
    totals = {'kc': 0.0, 'fat': 0.0, 'sat': 0.0, 'na': 0.0, 'fib': 0.0, 'sug': 0.0}
    weight = {'total': 0.0, 'veg': 0.0, 'legume': 0.0, 'protein': 0.0, 'starch': 0.0}
    grams_by_key = {}
    foods_in_dish = []
    unknown = []
    for ing in lines:
        if ing.get('optional') or re.search(r'اختياري|للتزيين|للتقديم', norm(ing.get('name') or '')):
            continue  # an optional line or a garnish is not part of the dish the cook eats
        frying_medium = bool(re.search(r'للقلي|غزير|للقلى', norm(ing.get('name') or '')))
        food = match_food(ing.get('name') or '')
        if food and food['key'] == 'salt' and PICKLE_DISH.search(norm(dish.get('name') or '')):
            continue  # brine, poured off, not eaten
        if not food:
            unknown.append('ingredient not in the nutrition table: %s' % (ing.get('name') or ''))
            continue
        g, why = to_grams(food, ing.get('quantity'), ing.get('unit'))
        if g is None:
            unknown.append('%s: %s' % (ing.get('name'), why))
            continue
        g = float(g)
        if food['key'] in BONE_IN_KEYS:
            nm = norm(ing.get('name') or '')
            if BONE_IN.search(nm) and not BONELESS.search(nm):
                g *= EDIBLE_BY_KEY.get(food['key'], BONE_IN_EDIBLE)
        elif EDIBLE_BY_NAME[0].search(norm(ing.get('name') or '')) and food['cat'] == 'protein':
            g *= EDIBLE_BY_NAME[1]
        if frying_medium:
            # a litre in the pan is not a litre on the plate: same 15% absorbed as scripts/healthy-rule.py
            g *= FRY_OIL_ABSORBED
        if not frying_medium:
            grams_by_key[food['key']] = grams_by_key.get(food['key'], 0.0) + g
        foods_in_dish.append((food, [norm(p) for p in food['pats']]))
        for k in totals:
            totals[k] += float(food[k]) * g / 100.0
        if food['cat'] != 'water':
            weight['total'] += g
        cat = food['cat']
        if cat in VEG_CATS:
            weight['veg'] += g
        elif food['key'] in LEGUME_KEYS:
            weight['legume'] += g
        elif food['key'] in PROTEIN_KEYS:
            weight['protein'] += g
        elif cat in STARCH_CATS:
            weight['starch'] += g
    per = {k: v / servings for k, v in totals.items()}
    wper = {k: v / servings for k, v in weight.items()}
    # ---- صحي
    if index_row.get('kind') == 'side' or (r.get('dishType') or '') in SIDE_TYPES:
        out['healthyReason'] = 'side dish, not a meal'
    elif unknown:
        out['healthyReason'] = 'unknown data, fails closed: ' + '; '.join(unknown[:3])
    else:
        fry = fried(r.get('steps') or [], foods_in_dish)
        reasons = []
        if fry:
            reasons.append('fried (%s)' % fry)
        if per['fat'] > 25:
            reasons.append('fat %.1f g' % per['fat'])
        if per['sat'] > 10:
            reasons.append('saturated %.1f g' % per['sat'])
        if per['na'] > 700:
            reasons.append('sodium %.0f mg' % per['na'])
        if per['sug'] > 5:
            reasons.append('added sugar %.1f g' % per['sug'])
        if per['kc'] > 700:
            reasons.append('calories %.0f' % per['kc'])
        if wper['starch'] > wper['veg']:
            reasons.append('starch-based (%.0f g starch vs %.0f g vegetable)' % (wper['starch'], wper['veg']))
        share = (wper['veg'] + wper['legume'] + wper['protein']) / wper['total'] if wper['total'] else 0
        if share < 0.5:
            reasons.append('vegetable+legume+protein %.0f%% of weight' % (share * 100))
        if wper['protein'] + wper['legume'] < 20:
            reasons.append('no protein or legume source (%.0f g)' % (wper['protein'] + wper['legume']))
        if reasons:
            out['healthyReason'] = ', '.join(reasons)
        else:
            out['healthy'] = True
            out['healthyReason'] = 'within all limits: %d kcal, %.1f g fat, %.1f g sat, %.0f mg sodium, %.1f g added sugar per serving' % (
                per['kc'], per['fat'], per['sat'], per['na'], per['sug'])
    # ---- اقتصادي
    out['essG'] = {k: round(g / servings, 1) for k, g in grams_by_key.items() if k in ESSENTIAL_EXPENSIVE}
    minutes = r.get('totalTimeMinutes')
    out['min'] = int(minutes) if isinstance(minutes, (int, float)) else None
    out['quick'] = bool(out['min'] is not None and out['min'] <= 35)  # the shipped rule: quick = total time <= 35 min
    out['pg'] = int(round(sum(out['essG'].values())))  # grams of expensive protein per person, same meaning as before
    out['nonEssG'] = {k: round(g / servings, 1) for k, g in grams_by_key.items() if k in NONESSENTIAL_EXPENSIVE}
    # ---- اقتصادية: what it costs, not how much protein it carries (main 2026-12-06, the owner's decision)
    ceiling = float(ECONOMY_RULE['ceiling_egp'])
    max_default = float(ECONOMY_RULE['max_default_share'])
    c = COSTS.get(dish.get('id') or '')
    if unknown:
        out['economyReason'] = 'unknown data, fails closed: ' + '; '.join(unknown[:3])
    elif not c:
        out['economyReason'] = 'no price: this dish is not in scripts/dish-costs.json (run scripts/compute-costs.mjs)'
    elif c.get('unpriced'):
        out['economyReason'] = 'price fails closed: %d line(s) with no price group' % int(c['unpriced'])
    elif c.get('defaultShare', 1) > max_default:
        out['economyReason'] = 'price mostly a guess: %.0f%% of the portion cost comes from lines with no quantity' % (
            100 * float(c['defaultShare']))
    elif float(c['per']) <= ceiling:
        out['economy'] = True
        out['economyReason'] = 'costs %.0f EGP a portion, under the %d EGP ceiling' % (float(c['per']), int(ceiling))
    else:
        out['economyReason'] = 'costs %.0f EGP a portion, over the %d EGP ceiling' % (float(c['per']), int(ceiling))
    return out

# ---------------------------------------------------------------- main
def previous_rows():
    """The tags.json already on disk, so quick/pg/min are carried over instead of being recomputed from a
    different basis (they drive the fridge tiebreakers, not the chips)."""
    try:
        return {t['id']: t for t in json.load(open(OUT, encoding='utf-8'))}
    except Exception:
        return {}

def main(argv):
    prev = previous_rows()
    with open(NUTRITION, encoding='utf-8') as f:
        _ = json.load(f)
    index = {e['id']: e for e in json.load(open(INDEX, encoding='utf-8'))}
    rows, report = [], []
    missing = []
    for did, row in sorted(index.items()):
        path = os.path.join(DISH_DIR, did + '.json')
        if not os.path.exists(path):
            missing.append(did)
            continue
        dish = json.load(open(path, encoding='utf-8'))
        v = verdict(dish, row)
        v3 = V3_BY_ID.get(did)
        if v3:
            v['healthy'] = v3['verdict'] != 'no'
            fails = ', '.join(v3.get('fails') or [])
            cond = (v3.get('healthyCondition') or '').strip()
            if not v['healthy']:
                v['healthyReason'] = 'v3: fails ' + fails
            elif cond:
                v['healthyReason'] = 'v3: within the hard limits, needs: ' + cond
            else:
                v['healthyReason'] = 'v3: passes every criterion'
        old = prev.get(did) or {}
        for k in ('quick', 'min', 'pg'):
            if k in old:
                v[k] = old[k]
        cond_out = (v3.get('healthyCondition') or '') if v3 else CONDITIONS.get(did, '')
        row_out = {'id': did, 'healthyCondition': cond_out, **{k: v[k] for k in ('healthy', 'healthyReason', 'economy', 'economyReason', 'quick', 'min', 'pg', 'essG', 'nonEssG')}}
        # the note keeps its own field and is written only when there is one, so the file stays the shape it had
        if SAFETY.get(did):
            row_out['safetyNote'] = SAFETY[did]
        rows.append(row_out)
        report.append({'id': did, 'name': dish.get('name'), 'dishType': row.get('dishType'),
                       'mealTypes': row.get('mealTypes') or [], **v})
    # main 2026-12-06: the reviewed list (nutritionist pass) is now the authority, so this script no longer overwrites
    # tags.json on every build - the rule output above is evidence only. --write regenerates the rule-derived file from
    # scratch (a fresh baseline); --check validates the committed file instead.
    if '--write' in argv:
        with open(OUT, 'w', encoding='utf-8') as f:
            json.dump(rows, f, ensure_ascii=False, indent=0)
            f.write('\n')
    h = sum(1 for r in report if r['healthy'])
    e = sum(1 for r in report if r['economy'])
    sys.stderr.write('dishes %d, healthy %d, economy %d, no dish file %d\n' % (len(rows), h, e, len(missing)))
    carried = set(r['id'] for r in rows if r.get('healthyCondition'))
    legacy = sorted(set(CONDITIONS) - carried)
    sys.stderr.write('conditions %d carried, %d legacy (map entries with no dish in the library)\n' % (len(carried), len(legacy)))
    if legacy:
        sys.stderr.write('legacy: ' + ' '.join(legacy) + '\n')
    if '--report' in argv:
        import csv
        p = argv[argv.index('--report') + 1]
        with open(p, 'w', newline='', encoding='utf-8-sig') as f:
            w = csv.DictWriter(f, fieldnames=list(report[0].keys()))
            w.writeheader()
            w.writerows(report)
    if '--check' in argv:
        live = json.load(open(OUT, encoding='utf-8'))
        by_id = {r['id']: r for r in live}
        bad = []
        if set(by_id) != set(index):
            sys.stderr.write('FAIL: tags.json ids differ from the index (%d rows vs %d)\n' % (len(by_id), len(index)))
            return 1
        for did, r in by_id.items():
            if not isinstance(r.get('healthy'), bool) or not isinstance(r.get('economy'), bool):
                bad.append(did + ' (verdict)')
            elif not r.get('healthyReason') or not r.get('economyReason'):
                bad.append(did + ' (reason)')
            elif len(r.get('healthyCondition') or '') > 300:
                bad.append(did + ' (condition too long)')
            elif (r.get('healthyCondition') or '').strip() and not r['healthy']:
                bad.append(did + ' (condition on a dish that is not healthy)')
            elif SAFETY.get(did) and (r.get('safetyNote') or '') != SAFETY[did]:
                bad.append(did + ' (safety note missing or changed)')
            elif r.get('safetyNote') and r['safetyNote'] in (r.get('healthyCondition') or ''):
                bad.append(did + ' (safety note repeated inside the condition)')
        if bad or missing:
            sys.stderr.write('FAIL: %d rows invalid (%s), %d dishes without a dish file\n' % (len(bad), ', '.join(bad[:5]), len(missing)))
            return 1
        sys.stderr.write('checked %d rows: every dish has a verdict, a reason, and a condition only when healthy\n' % len(by_id))
    return 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
