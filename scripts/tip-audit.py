#!/usr/bin/env python3
"""Rank dish tips that name a food their own dish never mentions.

Method (main 2026-12-04): the taxonomy is the lexicon (src/lib/ingredients/taxonomy.ts, Arabic names and
Arabic aliases only - Latin aliases are skipped, they never appear in a tip), staples are excluded because
"water", "salt", "oil" and "broth" are assumed and a tip about them is not a contradiction, and a word that
appears in the dish's own ingredients, steps or name is not missing.

Words are compared without their definite article, and without a preposition in front of it («الحلوة»,
«بالليمون» and «ليمون» are one word), on both sides, so an article is not a hit. Matching is by ingredient,
not by spelling: a dish that says «فطر» and a tip that says «مشروم» are the same mushroom, and the tip is not
flagged for it.

Words that are not evidence of an ingredient are never matched (NOT_EVIDENCE below): cooking verbs that are
also food names, generic nouns, and adjectives. All 47 candidates of the 2026-12-04 hand review were one of
those words, not a real contradiction, which is why they are excluded here instead of being disproved by hand.

Output is a RANKING, not a verdict: Arabic inflection and synonyms still produce false hits. Every candidate
is read by hand before a tip is rewritten or emptied, and a tip read and kept is recorded in
data/tip-audit-reviewed.json as {id, tip} with the exact tip text, so editing the tip re-flags it.

Coverage: every entity in the catalog is read (all 172, whichever constructor declares it), so a tip is
checked against vegetables, proteins, carbs and dairy too, not only the extras. What it still cannot do: see a
food the catalog has no word for (رقاق is a bread but the catalog does not say so), link two names the catalog
keeps apart, or judge whether a tip is good advice. "candidates: 0" means no unreviewed tip names an
ingredient its own dish never uses; it does not mean every tip is proven.

Run: python3 scripts/tip-audit.py            # prints the ranking, writes /tmp/tipcands.json
"""
import json,glob,os,re,sys

STAPLE={'water','salt','oil','olive_oil','butter','broth','sugar','flour','ghee','pepper','black_pepper','yeast','baking_powder','vinegar','milk'}

# A word here is not evidence that a dish is missing an ingredient. Three classes, all from the
# 2026-12-04 hand review of 47 candidates, where every single one was one of these words:
#   verbs that are also food names - حمّص (to toast) vs chickpeas, سلق (to boil) vs chard, حمّر (to brown)
#   generic nouns                  - صلصة and صوص (any sauce), عجين and عجينة (any dough or batter),
#                                    ورق and ورقة (paper or a leaf), جبنة (any cheese), زيت (any oil),
#                                    دقيق (flour)
#   adjectives                     - ناشف (dry), خشن (coarse), أخضر and خضرا (green), طازج (fresh),
#                                    ريحة (smell), حلوة (sweet)
# بصل (onion) is here as a generic noun too: it is in the app's assumed pantry list, and the dish files spell
# it «بصلة», so a tip's bare «بصل» used to miss the dish's own word and flag. The rest are the same kind of
# word met in the same review: مبشور and مطحون (grated, ground), لحم (meat, any), سمك (fish, but also
# thickness), خضره (greens), حار (hot, spicy). Colours are here because a colour inside a longer alias
# («زبيب أصفر») would otherwise make «أصفر» mean raisins.
# Add a word here only with a tip that proves it, never to quiet a candidate you did not read.
NOT_EVIDENCE={'حمص','سلق','حمر','صلصه','صوص','عجين','عجينه','ورق','ورقه','جبنه','زيت','دقيق',
              'ناشف','ناشفه','خشن','اخضر','خضرا','طازج','ريحه','حلوه','بصل',
              'مبشور','مطحون','لحم','سمك','خضره','حار',
              'اصفر','اسود','احمر','ابيض','بيضا','ازرق','وسط','معجون'}

def norm(s):
    s=re.sub('[\u064B-\u065F\u0670\u0640]','',s)
    return s.replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه').replace('ؤ','و').replace('ئ','ي')

def stems(w):
    """The word plus its plain inflections: without the definite article or the preposition in front of it
    («الحلوة», «حلوة», «بالليمون», «ليمون»), and without a final ة/ه («جزرة» and «جزر»)."""
    out={w}
    if w.startswith('ال') and len(w)>4: out.add(w[2:])
    for p in ('بال','كال','فال','وال'):
        if w.startswith(p) and len(w)>5: out.add(w[3:])
    if w.startswith('لل') and len(w)>4: out.add(w[2:])
    for v in list(out):
        if v.endswith('ه') and len(v)>3: out.add(v[:-1])
    return out

def words(s, minlen=2):
    """Words of a sentence, each expanded to its stems. Two letters is the floor because a food name can be
    two letters («رز»); the particles that short are not in the lexicon, so they never match anything."""
    s=norm(s); s=re.sub('[^\u0621-\u064A ]',' ',s)
    out=set()
    for w in s.split():
        if len(w)<minlen: continue
        st=stems(w)
        if st & NOT_EVIDENCE: continue   # the whole word is not evidence, not just the offending stem
        out|=st
    return sorted(out)

def build_lexicon(src):
    # An entity's own name is never evidence for a different entity, even when a longer alias of that other
    # entity contains it: «عيش» is bread, so breadcrumbs' alias «عيش ناشف مطحون» must not claim «عيش».
    reserved={}
    for i,name,al in re.findall(r"[A-Za-z]\('([^']+)',\s*'([^']+)',[^[]*\[([^\]]*)\]",src):
        for w in words(name, 2): reserved.setdefault(w,i)
    lex={}
    for i,name,al in re.findall(r"[A-Za-z]\('([^']+)',\s*'([^']+)',[^[]*\[([^\]]*)\]",src):
        if i in STAPLE: continue
        toks=list(words(name, 2))
        for a in re.findall(r"'([^']+)'",al):
            if a.isascii(): continue
            toks.extend(words(a, 2))
        for w in toks:
            if stems(w) & NOT_EVIDENCE: continue
            if w in reserved and reserved[w]!=i: continue
            lex.setdefault(w,i)
    return lex

def missing_entities(tip, own, lex):
    """Entities a tip names that the dish never uses. Compared as entities, not spellings, so a dish that
    says «فطر» and a tip that says «مشروم» are the same mushroom and not a hit."""
    own_ents={lex[w] for w in own if w in lex}
    return sorted({lex[w] for w in words(tip) if w in lex} - own_ents)

def audit(root='.'):
    src=open(os.path.join(root,'src/lib/ingredients/taxonomy.ts'),encoding='utf-8').read()
    lex=build_lexicon(src)
    rev_path=os.path.join(root,'data/tip-audit-reviewed.json')
    REV=set()
    if os.path.exists(rev_path):
        REV={(r['id'],r['tip']) for r in json.load(open(rev_path,encoding='utf-8'))}
    cands=[]
    for f in sorted(glob.glob(os.path.join(root,'public/library/dish/*.json'))):
        d=json.load(open(f,encoding='utf-8')); r=d.get('recipe',{})
        ings=[i.get('name','') for i in r.get('ingredients',[])]
        steps=[(s.get('instruction') if isinstance(s,dict) else str(s)) for s in r.get('steps',[])]
        own=set(words(' '.join(ings)+' '+' '.join(steps)+' '+d.get('name','')))
        for t in (r.get('tips') or []):
            miss=missing_entities(t,own,lex)
            if miss and (d['id'],t) not in REV:
                cands.append({'id':d['id'],'name':d.get('name',''),'tip':t,'missing':','.join(miss)})
    cands.sort(key=lambda c:(-len(c['missing'].split(',')),c['id']))
    return cands

def main():
    cands=audit('.')
    print('candidates:',len(cands))
    json.dump([{'id':c['id'],'name':c['name'],'tip':c['tip'],'missing':c['missing']} for c in cands],
              open('/tmp/tipcands.json','w'), ensure_ascii=False, indent=1)
    for c in cands[:14]:
        print(f"{c['id']}|{c['name']}|miss={c['missing']}|{c['tip'][:120]}")
    if cands: sys.exit(1)  # every flagged tip is either rewritten or listed in data/tip-audit-reviewed.json after a hand read

if __name__=='__main__':
    main()
