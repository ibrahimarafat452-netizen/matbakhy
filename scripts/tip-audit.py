#!/usr/bin/env python3
"""Rank dish tips that name a food their own dish never mentions.

Method (main 2026-12-04): the taxonomy is the lexicon (src/lib/ingredients/taxonomy.ts, Arabic names and
Arabic aliases only - Latin aliases are skipped, they never appear in a tip), staples are excluded because
"water", "salt", "oil" and "broth" are assumed and a tip about them is not a contradiction, and a word that
appears in the dish's own ingredients, steps or name is not missing.

Output is a RANKING, not a verdict: Arabic inflection and synonyms still produce false hits (a dish named
«بطاطا حلوة» gets flagged for sweet_potato because the tip says «البطاطا الحلوة»). Every candidate is read by
hand before a tip is rewritten or emptied.

Run: python3 scripts/tip-audit.py            # prints the ranking, writes /tmp/tipcands.json
"""
import json,glob,re
src=open('src/lib/ingredients/taxonomy.ts',encoding='utf-8').read()
ents=re.findall(r"e\('([^']+)',\s*'([^']+)',\s*'[a-z]+',\s*'[a-z]+',\s*\[([^\]]*)\]",src)
STAPLE={'water','salt','oil','olive_oil','butter','broth','sugar','flour','ghee','pepper','black_pepper','yeast','baking_powder','vinegar','milk'}
def norm(s):
    s=re.sub('[\u064B-\u065F\u0670\u0640]','',s)
    return s.replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه').replace('ؤ','و').replace('ئ','ي')
def words(s):
    s=norm(s); s=re.sub('[^\u0621-\u064A ]',' ',s)
    return [w for w in s.split() if len(w)>=3]
lex={}
for i,name,al in ents:
    if i in STAPLE: continue
    for w in words(name): lex.setdefault(w,i)
    for a in re.findall(r"'([^']+)'",al):
        if a.isascii(): continue
        for w in words(a): lex.setdefault(w,i)
import os,sys
REV=set()
if os.path.exists('data/tip-audit-reviewed.json'):
    REV={(r['id'],r['tip']) for r in json.load(open('data/tip-audit-reviewed.json',encoding='utf-8'))}
cands=[]
for f in glob.glob('public/library/dish/*.json'):
    d=json.load(open(f,encoding='utf-8')); r=d.get('recipe',{})
    ings=[i.get('name','') for i in r.get('ingredients',[])]
    steps=[(s.get('instruction') if isinstance(s,dict) else str(s)) for s in r.get('steps',[])]
    own=set(words(' '.join(ings)+' '+' '.join(steps)+' '+d.get('name','')))
    for t in (r.get('tips') or []):
        missing=sorted({lex[w] for w in words(t) if w in lex and w not in own})
        if missing and (d['id'],t) not in REV: cands.append((len(missing), d['id'], d.get('name',''), t, ','.join(missing), len(steps)))
cands.sort(reverse=True)
print('candidates:',len(cands))
json.dump([{'id':c[1],'name':c[2],'tip':c[3],'missing':c[4]} for c in cands], open('/tmp/tipcands.json','w'), ensure_ascii=False, indent=1)
for c in cands[:14]: print(f"{c[1]}|{c[2]}|miss={c[4]}|{c[3][:120]}")

if cands: sys.exit(1)  # every flagged tip is either rewritten or listed in data/tip-audit-reviewed.json after a hand read
