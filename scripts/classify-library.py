#!/usr/bin/env python3
"""Rule-based dishType + mealTypes for the static library index (the pipeline stored every dish as generic/any).
Deterministic keyword rules, first match wins; ids in OVERRIDE win over rules. Unmatched dishes stay UNCLASSIFIED
(dishType omitted, mealTypes omitted) and are reported, never guessed. Usage: classify-library.py <index.json> [--write]"""
import json, re, sys
B, L, D, S = 'breakfast', 'lunch', 'dinner', 'snack'
RULES = [  # (regex on name, dishType, meals)
  (r'أم علي|رقاق بالقشطة|جلاش بالمكسرات', 'dessert', [S]),
  (r'أرز مقلي', 'rice', [L]),
  (r'طعمية|فلافل', 'fried', [B, D]),
  (r'كشك', 'soup', [D]),
  (r'^كشري|كشري', 'legumes', [L]),
  (r'محشي|محشية|حمام|بط محشي|يبرق|ورق عنب|ممبار', 'stuffed', [L]),
  (r'شوربة|حريرة|جازباتشو|رامن|بوبوتي|فو ', 'soup', [D]),  # (D) soups are an evening/light meal, not lunch
  (r'(?<![اأ])بيض(?!اء)|عجة|أومليت|شكشوك|تورتيا إسبانية|مرقاز|فول بالبيض', 'eggs', [B, D]),
  (r'فول (مدمس|إسكندراني|بالزيت|بالزبدة|بالطماطم|بالحمص|نابت|شامي|مغربي)|بصارة', 'legumes', [B, D]),
  (r'عصيدة|بليلة|مناقيش|صفيحة|فطير|عيش|مسمن|بريك|بان كيك|وافل|فرنش توست|كريب|جبنة قديمة', 'pastry', [B]),
  (r'حمص بالطحينة|متبل|بابا غنوج|مكدوس|زعلوك', 'dip', [B, D, S]),
  (r'فتوش|تبولة|سلطة|سيفيتشي', 'salad', [L, D]),
  (r'سمك|صيادية|سنجاري|جمبري|رنجة|سمك متوسطي', 'fish', [L]),
  (r'مكرونة|سباجيتي|بيني|كربونارا|لازانيا|نيوكي|نودلز|تشاو مين|باد تاي|بيست|بستو', 'pasta', [L, D]),
  (r'بيتزا|هامبرجر|برجر|شاورما|حواوشي|جيروس|بان مي|كيساديا|بوريتو|تاكوس|ناتشوز|فاهيتا', 'sandwich', [L, D]),
  (r'كفتة مشوية|مشوية|مشوي|سوتيه|سويا|ساتيه|كباب|تيكا|بيري بيري|مندي|تيرياكي|شيش طاووق', 'grill', [L]),
  (r'مقلي|بانية|كرسبي|كوردون|محمرة|سمبوسة|رقاق|جلاش|كبة|شباكية|إمباناداس', 'fried', [L, D]),
  (r'كنافة|بسبوسة|بلح|زلابية|قطايف|رز بلبن|مهلبية|لقمة|بقلاوة|سوابع|كعك|غريبة|بسكوتة|أم علي|مسفوف|فلان|تشوروس|عاشوراء|بغرير|شعرية باللبن|معصوب', 'dessert', [S]),
  (r'أرز|رز |بيلاو|برياني|كبسة|مقلوبة|منسف|مجدرة|جولوف|ريزوتو|باييا|ماجبوس|بيبيمباب|مسخن|روز معمر|جريش|كسكس|موروز|كون بويو|كون كامارونيس|ناسي|أرز مكسيكي', 'rice', [L]),
  (r'عدس|فاصوليا|لوبيا|ميسير|فيجوادا|ويكة|فول', 'legumes', [L]),
  (r'كفتة جمبري', 'fish', [L]),
  # batch 2026-12-03 (authors A/B2/C): sandwiches, cheese/labneh plates, plain cooked vegetables, cakes
  (r'ساندوتش|سندوتش', 'sandwich', [B, D]),
  (r'جبنة قريش|جبنة بيضاء|جبنة رومي|لبنة|طحينة|حمص بالكمون|حمص بالصلصة|جواكامولي', 'dip', [B, D, S]),
  (r'كوب كيك|كيكة', 'dessert', [S]),
  (r'كوسة بالحاوي|بالحاوي', 'stew', [L]),
  (r'شوفان', 'generic', [B]),
  (r'فطار بسطرمة', 'eggs', [B]),
  (r'بطاطا حلوة|صينية خضار|راتاتوي|فريكة بالخضار|بسلة بالجزر|كوسة بالصلصة|كوسة بالطماطم|كرنب بالصلصة|كرنب بالطماطم|قرنبيط بالصلصة|لفت بالطماطم', 'side', [L, D]),
  (r'ملوخية|بامية|مسقعة|موزاكا|طاجن|قلقاس|سبانخ|سلق|كوارع|كاري|ماسالا|بتر تشيكن|جولاش|ستروجانوف|تشيلي|بسطيلة|كوسا|فتة|ثريد|مرقوق|هريس|مافيه|دورو|تشاكالاكا|بيكاديو|لومو|دجاج|فراخ|لحمة|لحم|كبدة|سجق|حرشة|بيف|سمين|لسان عصفور|بطاطس|باذنجان|ياسا|يخنة', 'stew', [L]),
]
OVERRIDE = {
  # dishes whose served name differs from the seed name the rules were tuned on: keep their previous classification (index-era values)
  'eg-031': ('grill', ['lunch']), 'wd-003': ('pasta', ['lunch', 'dinner']), 'lt-002': ('stew', ['lunch']), 'lt-005': ('salad', ['lunch', 'dinner']),
  'wd-057': ('dip', ['breakfast', 'snack']),
  'eg-129': ('dessert', ['breakfast', 'snack']), 'eg-130': ('sandwich', ['breakfast', 'dinner']),
  'eg-128': ('stew', ['lunch', 'dinner']), 'eg-122': ('stew', ['lunch', 'dinner']), 'eg-125': ('stew', ['lunch', 'dinner']), 'eg-126': ('grill', ['lunch', 'dinner']), 'wd-059': ('side', ['lunch', 'dinner']),
  'wd-058': ('side', ['lunch', 'dinner', 'snack']),
  'eg-115': ('stew', ['lunch']), 'wd-004': ('pasta', ['lunch', 'dinner']),
  # eg-112 جاكود نوبي: classified by the developer from name + ingredients (molokhia leaves boiled in broth, garlic taṣha) like the other molokhia dishes; main allowed it 2026-12-02, logged in the report
  'eg-112': ('stew', ['lunch']),
  'eg-005': ('legumes', ['breakfast', 'dinner']), 'eg-006': ('legumes', ['breakfast', 'dinner']), 'eg-007': ('legumes', ['breakfast', 'dinner']),
  'eg-008': ('legumes', ['breakfast', 'dinner']), 'eg-009': ('legumes', ['breakfast', 'dinner']), 'eg-003': ('legumes', ['breakfast', 'dinner']),
  'eg-004': ('legumes', ['breakfast', 'dinner']), 'eg-010': ('legumes', ['breakfast', 'dinner']), 'eg-002': ('legumes', ['breakfast', 'dinner']),
  'mt-119': ('rice', ['dinner', 'lunch']),
  'mt-120': ('soup', ['dinner']),
  'mt-121': ('rice', ['lunch', 'dinner']),
  'mt-122': ('stew', ['lunch', 'dinner']),
  'mt-123': ('rice', ['lunch', 'dinner']),
  'mt-124': ('rice', ['lunch', 'dinner']),
  'mt-125': ('rice', ['lunch', 'dinner']),
  'mt-126': ('rice', ['dinner', 'lunch']),
  'mt-127': ('rice', ['lunch']),
  'mt-128': ('stew', ['dinner', 'lunch']),
  # owner batch 2026-12-05 (35 healthy dishes from the 40): pinned so the name rules cannot re-type them.
  # eg-591 (roast cauliflower) read as pastry and eg-593 (oven ta'meya) read as fried; both are baked, and the
  # healthy rule's pastry/fried auto-exclusion would otherwise throw out a dish that never touches a fryer.
  'eg-582': ('eggs', ['breakfast', 'dinner']),
  'eg-583': ('generic', ['breakfast']),
  'eg-584': ('legumes', ['lunch']),
  'eg-585': ('grill', ['lunch']),
  'eg-586': ('stew', ['lunch']),
  'eg-587': ('grill', ['lunch']),
  'eg-588': ('salad', ['lunch', 'dinner']),
  'eg-589': ('soup', ['dinner']),
  'eg-590': ('dip', ['breakfast', 'dinner', 'snack']),
  'eg-591': ('side', ['lunch', 'dinner']),
  'eg-592': ('generic', ['breakfast']),
  'eg-593': ('legumes', ['breakfast', 'dinner']),
  'eg-594': ('eggs', ['breakfast', 'dinner']),
  'eg-598': ('stew', ['lunch']),
  'eg-600': ('salad', ['lunch', 'dinner']),
  'eg-601': ('salad', ['lunch', 'dinner']),
  'eg-602': ('grill', ['lunch']),
  'eg-603': ('fish', ['lunch']),
  'eg-604': ('legumes', ['lunch']),
  'eg-605': ('dip', ['breakfast', 'dinner', 'snack']),
  'eg-606': ('dip', ['breakfast', 'dinner', 'snack']),
  'eg-607': ('dip', ['breakfast', 'dinner', 'snack']),
  'eg-608': ('salad', ['lunch', 'dinner']),
  'eg-609': ('salad', ['lunch', 'dinner']),
  'eg-610': ('salad', ['lunch', 'dinner']),
  'eg-611': ('soup', ['dinner']),
  'eg-612': ('soup', ['dinner']),
  'eg-613': ('soup', ['dinner']),
  'eg-614': ('grill', ['lunch']),
  'eg-615': ('grill', ['lunch']),
  'eg-616': ('dip', ['breakfast', 'dinner', 'snack']),
  'eg-617': ('stew', ['lunch']),
  'eg-618': ('stew', ['lunch']),
  'eg-620': ('stuffed', ['lunch']),
  'eg-621': ('stew', ['lunch']),
}
def classify(e):
    if e['id'] in OVERRIDE:
        t, m = OVERRIDE[e['id']]; return t, m
    for rx, t, m in RULES:
        if re.search(rx, e['name']): return t, m
    return None, None
if __name__ == '__main__':
    path = sys.argv[1]; ix = json.load(open(path)); out = []; un = []
    from collections import Counter
    c = Counter(); mc = Counter()
    for e in ix:
        t, m = classify(e)
        e = {k: v for k, v in e.items() if k not in ('dishType', 'mealTypes')}
        if t: e['dishType'] = t; e['mealTypes'] = m; c[t] += 1
        else: un.append(e['id'] + ':' + e['name'])
        for x in (m or []): mc[x] += 1
        out.append(e)
    print('classified', len(ix) - len(un), 'of', len(ix), dict(c), dict(mc)); print('UNCLASSIFIED', un)
    if '--write' in sys.argv: json.dump(out, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
