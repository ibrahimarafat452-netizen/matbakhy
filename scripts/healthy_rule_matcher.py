# -*- coding: utf-8 -*-
import re
TASHKEEL = re.compile(r'[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED]')
def norm(s):
    s = TASHKEEL.sub('', s or '').replace('ـ','')
    s = re.sub(r'[أإآ]','ا',s).replace('ة','ه').replace('ى','ي')
    return re.sub(r'\s+',' ',s).strip()

def canon_word(w):
    for pre in ('وبال','فبال','وكال','بال','كال','فال','وال','لل','ال'):
        if w.startswith(pre) and len(w) > len(pre)+1:
            w = w[len(pre):]; break
    if w.endswith('ه') and len(w) > 3: w = w[:-1]
    return w

def canon(s):
    toks = re.findall(r'[\u0600-\u06FF]+', norm(s))
    return ' ' + ' '.join(canon_word(t) for t in toks) + ' '

def has(name, pat):
    """whole-word (normalised) sequence match: 'لحمه كندوز' matches pat 'لحم', 'محمص' does not match 'حمص'"""
    nc = canon(name)
    for alt in pat.split('|'):
        pc = canon(alt)
        if pc.strip() and pc in nc:
            return True
    return False
