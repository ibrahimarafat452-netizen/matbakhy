# -*- coding: utf-8 -*-
"""Healthy tag - rule v4. Deterministic, per serving, applies to any recipe.

SOURCE OF TRUTH. This file is the independent reviewer's reference implementation,
copied verbatim, plus one classifier fix the owner approved on 2026-12-05:
«مفروم» no longer means red meat (minced onion, garlic, parsley and molokhia were
counted as beef); «لحمة مفرومة» still matches لحم. Everything else is unchanged.
The other changes are the matcher import path (same directory) and the __main__
block, which reads the repo's dish JSONs instead of /tmp. Do not tune
the rule to raise the count: fix the dish data instead.
"""
import json, re, glob, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from healthy_rule_matcher import has, canon, norm
from collections import Counter

DENS = {'g':1.0,'kg':1000.0,'ml':1.0,'l':1000.0,'tbsp':15.0,'tsp':5.0,'cup':240.0,
        'pinch':1.0,'handful':25.0,'can':400.0,'bunch':30.0,'clove':3.0,'slice':30.0}
FATD = {'tbsp':14.0,'tsp':4.5,'cup':216.0,'ml':0.92,'l':920.0}
PIECE = [(r'طماطم|بندوره',120),(r'بصل',100),(r'بيض',50),(r'جزر',80),(r'كوسه',150),(r'باذنجان',250),
 (r'فلفل',100),(r'بطاطس',150),(r'ليمون',60),(r'خيار',100),(r'فرخه|دجاج',1200),
 (r'لحم|كفته|بتلو|ضاني|ستيك',100),(r'سمك',150),(r'ثوم|توم',3),(r'جبن',110),(r'عيش|خبز|رغيف',100)]
CUPD = [(r'دقيق|سمولينا',120),(r'ارز|رز|برغل|فريك|كسكس|شعريه|مكرونه',180),(r'سكر',200),
        (r'جبن|موتزاريلا|شيدر|رومي|بارميزان',110)]

def cls(n):
    if has(n,'فسيخ|ملوحه|رنجه|انشوجه|سردين مملح|بطارخ'): return 'saltfish'
    if has(n,'سجق|بسطرمه|مرقاز|لانشون|هوت دوج|سوسيس|سلامي|بيرجر|برجر|مورتاديلا|ناجتس'): return 'proc'
    if has(n,'مخلل|طرشي|طراشي|كبيس'): return 'pickle'
    if has(n,'مايونيز|بشاميل'): return 'mayo'
    if has(n,'زيت') and has(n,'زيتون'): return 'oil'
    if has(n,'زيت|سمن|زبده|مارجرين|قشطه|كريمه'): return 'oil'
    if has(n,'طحينه|كاجو|جوز|لوز|فستق|بندق|صنوبر|سمسم|بذور|فول سوداني|مكسرات'): return 'nut'
    if has(n,'زيتون'): return 'olive'
    if has(n,'قريش|ريكوتا|لبنه'): return 'lean_cheese'
    if has(n,'جبن|بارميزان|شيدر|موتزاريلا|حلوم|دمياطي|فيتا|ريكفورد'): return 'cheese'
    if has(n,'سكر|عسل|دبس|قطر|شيره|شوكولاته|نوتيلا|مربي|حلاوه'): return 'sugar'
    if has(n,'مرق|شوربه|ماجي|مكعبات مرق|مكعب مرق'): return 'broth'
    if has(n,'حمام|بط|اوز'): return 'fatbird'
    if has(n,'زبادي|لبن رايب'): return 'dairy'
    if has(n,'بيض'): return 'egg'
    if has(n,'فراخ|فرخه|دجاج|صدور|وراك'): return 'poultry'
    if has(n,'سمك|جمبري|بلطي|بوري|سلمون|تونه|ماكريل|سردين|كابوريا|كاليماري'): return 'fish'
    if has(n,'لحم|كفته|بتلو|ضاني|بقري|ستيك|ريش|كبده|عكاوي|كوارع|ممبار'): return 'red'
    if has(n,'عدس|فول|حمص|فاصوليا|لوبيا|بسله|ترمس'): return 'legume'
    if has(n,'ارز|رز|مكرونه|شعريه|عيش|خبز|دقيق|سمولينا|كسكس|بطاطس|نودلز|برغل|فريك|شوفان|تورتيلا|جلاش|بقسماط|نشا'): return 'starch'
    if has(n,'فلفل اسود|فلفل ابيض|شطه|بابريكا|كمون|كركم|قرفه|بهار|زعتر|لورا|حبهان|مستكه|سماق|نعناع|زنجبيل|كاري|فانيليا|بيكنج|صودا'): return 'spice'
    if has(n,'صلصه|معجون|صوص|عصير'): return 'sauce'
    if has(n,'كوسه|كوسا|باذنجان|جزر|فلفل|سبانخ|باميه|كرنب|ملفوف|فاصوليا خضرا|بسله خضرا|بروكلي|قرنبيط|كرفس|مشروم|خيار|جرجير|سلق|لفت|شلجم|خرشوف|ملوخيه|ورق عنب|خبيزه|رجله|طماطم|بندوره|بصل اخضر|شمندر|بنجر|ذره'): return 'veg'
    return 'other'

def grams(it, c):
    q = it.get('quantity'); u = norm(it.get('unit') or ''); n = norm(it.get('name'))
    if q in (None,'',0): return None
    try: q = float(q)
    except Exception: return None
    if u in ('piece',''):
        for pat,g in PIECE:
            if re.search(pat,n): return q*g
        return q*100.0
    if u=='clove': return q*3.0
    if u=='cup':
        if c in ('oil','nut','olive'): return q*FATD['cup']
        for pat,g in CUPD:
            if re.search(pat,n): return q*g
        return q*240.0
    if c in ('oil','nut','olive') and u in FATD: return q*FATD[u]
    return q*DENS.get(u,15.0)

FRY_STRONG = re.compile(r'زيت غزير|زيت للقلي|زيت يغمر|غمر في زيت|في زيت غزير|فرايدر|غمره في زيت|(اقلي|اقله|نقلي|نقله|يقلي|يقله|تقلي|تقله|هنقلي)[^.]{0,15}زيت')

# Owner decision 2026-12-05 (via main), after review: these two are not healthy even
# though they clear every rule threshold, so they are excluded by id. Nothing else is.
OWNER_OUT = {'eg-027': 'حواوشي (عيش + لحمة مفرومة، الدهن الحقيقي مش محسوب)',
             'wd-040': 'شوربة بصل فرنسية (خضار 50 ودهن 7 على الحد)'}

def judge(d):
    rec = d['recipe']; flags=[]
    name = rec.get('name') or d.get('name') or ''
    srv = rec.get('servings') or 0
    if not srv or srv < 1: srv=4; flags.append('servings مفقود')
    M = dict(fat=0.,sugar=0.,red=0.,lean=0.,leg=0.,starch=0.,veg=0.,fcheese=0.,lcheese=0.,
             proc=0.,saltfish=0.,pickle=0.,mayo=0.)
    ings = rec.get('ingredients') or []
    unknown_fat=False
    if not ings: flags.append('مفيش مكونات')
    if has(name,'مخلل|طرشي|طراشي|كبيس'): M['pickle']+=999
    if has(name,'فسيخ|ملوحه|رنجه'):      M['saltfish']+=999
    if has(name,'سجق|بسطرمه|مرقاز|لانشون|ناجتس|برجر'): M['proc']+=999
    if has(name,'مايونيز|بشاميل'):       M['mayo']+=999
    for it in ings:
        n = it.get('name') or ''; c = cls(n); g = grams(it,c)
        if g is None:
            if c in ('oil','nut','olive'):
                if c=='olive' or has(n,'دهان|للدهان|تزيين|للتزيين|رش|للرش|سطح'):
                    g=5.0; flags.append('دهن للدهان بلا كمية (افترضنا 5جم): '+n)
                else:
                    unknown_fat=True; g=0.0; flags.append('دهن بكمية غير معروفة: '+n)
            elif c in ('poultry','fish','egg','red','legume','starch','veg','dairy','cheese','lean_cheese','sugar'):
                flags.append('كمية غير معروفة: '+n); g=0.0
            else: g=0.0
        pp = g/srv
        if   c=='oil':        M['fat']+=pp
        elif c=='nut':        M['fat']+=pp*0.55
        elif c=='olive':      M['fat']+=pp*0.15
        elif c=='lean_cheese':M['lcheese']+=pp
        elif c=='cheese':     M['fcheese']+=pp
        elif c=='sugar':      M['sugar']+=pp
        elif c=='proc':       M['proc']+=pp
        elif c=='saltfish':   M['saltfish']+=pp
        elif c=='pickle':     M['pickle']+=pp
        elif c=='mayo':       M['mayo']+=pp
        elif c=='red':        M['red']+=pp
        elif c in ('poultry','fish','egg','dairy'): M['lean']+=pp
        elif c=='legume':     M['leg']+=pp
        elif c=='starch':     M['starch']+=pp
        elif c=='veg':        M['veg']+=pp
    steps = norm(' '.join(s.get('instruction','') for s in (rec.get('steps') or [])))
    fried = bool(FRY_STRONG.search(steps)) or has(name,'مقلي|بانيه') or any(has(i.get('name') or '','مقلي|بانيه') for i in ings)
    M = {k:round(v,1) for k,v in M.items()}
    res = dict(metrics=M, flags=flags, servings=srv, dishType=rec.get('dishType'))
    def fail(code,txt): res.update(verdict='مش صحي',code=code,reason=txt); return res
    if d.get('id') in OWNER_OUT:
        return fail('owner','استثناء بقرار المالك: '+OWNER_OUT[d.get('id')])
    if rec.get('dishType') in ('dessert','pastry'): return fail('shape','حلويات/معجنات')
    if rec.get('dishType')=='fried':                return fail('fry','طبق مقلي')
    if fried:                        return fail('fry','قلي غزير')
    if M['proc']>0:                  return fail('proc','لحوم مصنعة')
    if M['saltfish']>0:              return fail('salt','سمك مملح')
    if M['pickle']>0:                return fail('pickle','مخلل/طرشي')
    if M['mayo']>0:                  return fail('mayo','مايونيز/بشاميل')
    if M['sugar']>5:                 return fail('sugar','سكر %sجم'%M['sugar'])
    if M['fcheese']>40:              return fail('cheese','جبنة دسمة %sجم'%M['fcheese'])
    if M['lcheese']>150:             return fail('lcheese','قريش/لبنة %sجم'%M['lcheese'])
    if M['red']>120:                 return fail('red','لحمة حمرا %sجم'%M['red'])
    if M['starch']>100:              return fail('starch','نشويات %sجم'%M['starch'])
    if unknown_fat:                  return fail('data','دهن بكمية غير معروفة')
    if M['fat']>10:                  return fail('fat','دهن مضاف %sجم'%M['fat'])
    veg,lean,leg,st,fat = M['veg'],M['lean'],M['leg'],M['starch'],M['fat']
    routes=[]
    if veg>=60 or (veg>=50 and fat<=8): routes.append('خضار')
    if leg>=80: routes.append('بقول')
    if lean>=100 and (veg>=50 or st<=60): routes.append('بروتين خفيف')
    if not routes:
        if lean>=100: why='بروتين %sجم لوحده (خضار %s، نشويات %s)'%(lean,veg,st)
        else: why='خضار %s، بروتين %s، بقول %s'%(veg,lean,leg)
        return fail('support','مفيش سند: '+why)
    res.update(verdict='صحي',code='ok',reason='سند: '+'+'.join(routes),route='+'.join(routes))
    return res

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DISH_DIR = os.path.join(ROOT, 'public', 'library', 'dish')

def run():
    rows = []
    for f in sorted(glob.glob(os.path.join(DISH_DIR, '*.json'))):
        d = json.load(open(f, encoding='utf-8')); j = judge(d); r = d['recipe']
        row = dict(j); row.update(id=d['id'], name=r.get('name'), cuisine=d.get('cuisine')); rows.append(row)
    return rows

if __name__=='__main__':
    rows = run()
    if '--json' in sys.argv:
        json.dump(rows, sys.stdout, ensure_ascii=False)
        sys.stdout.write('\n')
        sys.exit(0)
    H=[r for r in rows if r['verdict']=='صحي']
    print('total',len(rows),'صحي',len(H),'مش صحي',len(rows)-len(H))
    print(Counter(r['code'] for r in rows).most_common())
    print('flags:',sum(1 for r in rows if r['flags']))
    print()
    for r in sorted(H,key=lambda x:(x['dishType'] or '')):
        print(' %-7s %-9s %-34s %s'%(r['id'],(r['dishType'] or ''),r['name'][:32],r['route']))
