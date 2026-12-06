"""Refresh the figures inside tags.json from the current nutrition table, without touching a verdict.

main 2026-12-06: the 2026-12-06 review is the authority for healthy and for the condition, and the cost rule is the
authority for économie (30 EGP a portion, scripts/economy-rule.json), but the
numbers baked into the reason sentences (and into pg / essG / nonEssG) must come from the table as it is today,
otherwise the app serves «1200 g of chicken per serving» on a dish that carries 200 g.

    python3 scripts/refresh-tag-numbers.py            # rewrite public/library/tags.json
    python3 scripts/refresh-tag-numbers.py --check    # report what would change, write nothing

Run scripts/library-tags.py --report first if the table changed: this script reads the rule's fresh output and
merges it, keeping every reviewed field.
"""
import ast
import csv
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, 'public', 'library', 'tags.json')
# main 2026-12-06: the safety notes are carried on every refresh, whatever the verdict - a note is never a casualty of
# a number changing.
SAFETY = json.load(open(os.path.join(HERE, 'scripts', 'library-safety-notes.json'), encoding='utf-8'))
KEEP = ('healthy', 'healthyCondition', 'quick', 'min')
FRESH = ('healthyReason', 'economyReason', 'economy', 'pg', 'essG', 'nonEssG')


def strip_review(s):
    """One layer only: «reviewed 2026-12-06 -> healthy (rule said: X)» becomes X."""
    while True:
        cut = s.find('(rule said: ')
        if cut < 0 or not s.startswith('reviewed '):
            return s
        inner = s[cut + len('(rule said: '):]
        s = inner[:-1] if inner.endswith(')') else inner


def main(argv):
    check = '--check' in argv
    with tempfile.NamedTemporaryFile('w', suffix='.csv', delete=False) as tmp:
        path = tmp.name
    try:
        subprocess.run([sys.executable, os.path.join(HERE, 'scripts', 'library-tags.py'), '--report', path],
                       check=True, cwd=HERE)
        with open(path, encoding='utf-8-sig') as f:
            fresh = {r['id']: r for r in csv.DictReader(f)}
    finally:
        os.unlink(path)
    live = json.load(open(OUT, encoding='utf-8'))
    changed = 0
    for row in live:
        f = fresh.get(row['id'])
        if not f:
            continue
        for k in FRESH:
            new = f.get(k)
            if k in ('pg',):
                new = int(new)
            elif k in ('essG', 'nonEssG'):
                new = ast.literal_eval(new) if isinstance(new, str) else new
            if k == 'economy':
                new = (new == 'True') if isinstance(new, str) else bool(new)
            if k == 'pg':
                new = int(round(sum((new or {}).values()))) if isinstance(new, dict) else int(new)
            if row.get(k) != new:
                changed += 1
                if not check:
                    row[k] = new
        # main 2026-12-07: the sentence has to state the verdict it is attached to. The old branch wrote «-> healthy» for
        # every mismatch, so 58 dishes that are not healthy carried a reason saying they were, and a dish the review
        # cleared carried a rule that could not score as if the rule had decided.
        def say(key, tag, computed_ok):
            reviewed = 'healthy' if row['healthy'] else 'not healthy'
            if key == 'economyReason':
                reviewed = 'economy' if row['economy'] else 'not economy'
            if computed_ok:
                return strip_review(f[key])
            if 'fails closed' in f[key] or 'unknown data' in f[key]:
                return 'reviewed 2026-12-06: %s; the rule could not score it: %s' % (reviewed, strip_review(f[key]).replace('unknown data, fails closed: ', ''))
            return 'reviewed 2026-12-06: %s; rule said: %s' % (reviewed, strip_review(f[key]))
        row['healthyReason'] = say('healthyReason', 'healthy', row['healthy'] == (f['healthy'] == 'True'))
        # main 2026-12-06: the cost rule decides économie now, so its sentence is the rule's own, never a review's.
        row['economyReason'] = strip_review(f['economyReason'])
    for row in live:
        if isinstance(row.get('essG'), dict):
            row['pg'] = int(round(sum(row['essG'].values())))
        note = SAFETY.get(row['id'], '')
        if note:
            if row.get('safetyNote') != note:
                changed += 1
                row['safetyNote'] = note
        elif 'safetyNote' in row:
            changed += 1
            row.pop('safetyNote')
    if not check:
        with open(OUT, 'w', encoding='utf-8') as f:
            json.dump(live, f, ensure_ascii=False, indent=0)
            f.write('\n')
    sys.stderr.write('%s: %d field(s) refreshed on %d rows\n' % ('checked' if check else 'wrote', changed, len(live)))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
