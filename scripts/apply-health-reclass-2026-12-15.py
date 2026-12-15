"""Apply the owner-approved health reclassification of 2026-12-15 (Ibrahim via main, 7:35 PM).

Input: /downloads/matbakhy-health-reclass-2026-12-15-ced0c185.json, 412 changes produced by the classification agent.
Writes: src/data/health.json (verdicts + conditions + counts) and public/library/tags.json (healthy + healthyCondition),
because tests/unit/health-v3-binding.test.ts binds the two files together.

Codes: a condition keeps its old code when its words did not change; every new or rewritten condition gets the one new
reviewed code HOME (place 'other'), so the sheet shows it above the ingredients and nothing is invented about quantity or
method that the review did not say. No condition text is written by this script - every word comes from the input file.
"""
import json
from collections import Counter

SRC = '/downloads/matbakhy-health-reclass-2026-12-15-ced0c185.json'
HEALTH = 'src/data/health.json'
TAGS = 'public/library/tags.json'

HOME = {
    'place': 'other',
    'example': 'بدل اللحمة المفرومة العادية مفرومة قليلة الدهن',
    'meaning': 'شرط من إعادة تصنيف ٢٠٢٦-١٢-١٥ قابل للتنفيذ في البيت: استبدال مكوّن، أو تغيير طريقة الطهي، أو شيل حاجة. '
               'النص المكتوب هو الشرط نفسه، ومش تقليل كمية.',
}

data = json.load(open(SRC, encoding='utf-8'))
health = json.load(open(HEALTH, encoding='utf-8'))
tags = json.load(open(TAGS, encoding='utf-8'))
changes = data['changes']

dishes = health['dishes']
by_id = {t['id']: t for t in tags}

missing_health = [c['id'] for c in changes if c['id'] not in dishes]
missing_tags = [c['id'] for c in changes if c['id'] not in by_id]
assert not missing_health, f'ids not in health.json: {missing_health}'
assert not missing_tags, f'ids not in tags.json: {missing_tags}'
assert len({c['id'] for c in changes}) == len(changes), 'duplicate ids in the input'

# sanity on the input itself, before anything is written
bad_decision = [c['id'] for c in changes if c['decision'] not in ('healthy', 'healthy_with_conditions', 'not_healthy')]
assert not bad_decision, f'unknown decision: {bad_decision}'
too_many = []
empty_cond = []
for c in changes:
    parts = [p.strip() for p in (c.get('healthyCondition') or '').split('|') if p.strip()]
    if len(parts) > 3:
        too_many.append((c['id'], len(parts)))
    if c['decision'] == 'healthy_with_conditions' and not parts:
        empty_cond.append(c['id'])
assert not too_many, f'condition with more than 3 items: {too_many}'
assert not empty_cond, f'healthy_with_conditions with no text: {empty_cond}'

health['codes']['HOME'] = HOME

changed = Counter()
for c in changes:
    did = c['id']
    old = dishes[did]
    old_t = old.get('t') or []
    old_c = old.get('c') or []
    if c['decision'] == 'not_healthy':
        new = {'v': 'unhealthy'}
    elif c['decision'] == 'healthy':
        new = {'v': 'healthy'}
    else:
        texts = [p.strip() for p in c['healthyCondition'].split('|') if p.strip()]
        codes = []
        for t in texts:
            # a condition whose words did not change keeps the reviewed code it already had
            if t in old_t:
                codes.append(old_c[old_t.index(t)])
            else:
                codes.append('HOME')
        new = {'v': 'conditional', 'c': codes, 't': texts}
    dishes[did] = new
    changed[new['v']] += 1

counts = Counter(d['v'] for d in dishes.values())
health['counts'] = {'healthy': counts['healthy'], 'conditional': counts['conditional'], 'unhealthy': counts['unhealthy']}

for did, t in by_id.items():
    d = dishes[did]
    t['healthy'] = d['v'] != 'unhealthy'
    t['healthyCondition'] = ' | '.join(d.get('t') or [])

json.dump(health, open(HEALTH, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(HEALTH, 'a', encoding='utf-8').write('\n')
json.dump(tags, open(TAGS, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(TAGS, 'a', encoding='utf-8').write('\n')

# verification, from the files as written
health2 = json.load(open(HEALTH, encoding='utf-8'))
tags2 = json.load(open(TAGS, encoding='utf-8'))
c2 = Counter(d['v'] for d in health2['dishes'].values())
with_cond = [t for t in tags2 if (t.get('healthyCondition') or '').strip()]
healthy_true = [t for t in tags2 if t['healthy']]
healthy_clean = [t for t in healthy_true if not (t.get('healthyCondition') or '').strip()]
bad_bind = [t['id'] for t in tags2 if (t.get('healthyCondition') or '') != ' | '.join(health2['dishes'][t['id']].get('t') or [])]
over3 = [t['id'] for t in tags2 if len([p for p in (t.get('healthyCondition') or '').split('|') if p.strip()]) > 3]
applied = Counter(changed.values())
print(json.dumps({
    'input_changes': len(changes),
    'decisions': dict(applied),
    'health_counts': dict(c2),
    'tags_healthy_true': len(healthy_true),
    'tags_healthy_false': len(tags2) - len(healthy_true),
    'tags_with_condition': len(with_cond),
    'healthy_without_condition': len(healthy_clean),
    'bind_mismatches': bad_bind[:5],
    'bind_mismatch_count': len(bad_bind),
    'over_three': over3[:5],
    'codes': len(health2['codes']),
}, ensure_ascii=False, indent=1))
