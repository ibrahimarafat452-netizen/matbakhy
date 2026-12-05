#!/usr/bin/env python3
"""Removes two duplicate library dishes (gl-004, tb-111) from every place they are listed.

Reviewer's finding 2026-12-05: both repeat dishes the library already carries, so the shipped library
shows the same dish twice. Idempotent: a second run changes nothing. Refuses to write if any file would
not round-trip byte for byte at its own formatting, so an upstream format change can never be rewritten
silently by it.

Usage, from the repo root:  python3 scripts/remove-dupes.py
"""
import json, os, sys

DUPS = ['gl-004', 'tb-111']
INDEX = 'public/library/index.json'
TAGS = 'public/library/tags.json'
DEFINING = 'scripts/defining.json'
TIPS = 'data/tip-audit-reviewed.json'
DISH_DIR = 'public/library/dish'


def indent_of(raw, data):
    for ind in (1, 2):
        for nl in ('', '\n'):
            if json.dumps(data, ensure_ascii=False, indent=ind) + nl == raw:
                return ind
    return -1


def dump(data, ind, raw):
    return json.dumps(data, ensure_ascii=False, indent=ind) + ('\n' if raw.endswith('\n') else '')


def drop_rows(path, label):
    raw = open(path, encoding='utf-8').read()
    rows = json.loads(raw)
    ind = indent_of(raw, rows)
    if ind < 0:
        print('REFUSED: %s does not round-trip at indent 1 or 2' % label)
        sys.exit(1)
    kept = [r for r in rows if r.get('id') not in DUPS]
    if len(kept) != len(rows):
        open(path, 'w', encoding='utf-8').write(dump(kept, ind, raw))
    print('%s rows %d -> %d' % (label, len(rows), len(kept)))


def main():
    drop_rows(INDEX, 'index')
    drop_rows(TAGS, 'tags')
    drop_rows(TIPS, 'tip audit')

    raw = open(DEFINING, encoding='utf-8').read()
    before = json.loads(raw)
    lines = raw.split('\n')
    kept = [ln for ln in lines if not any(ln.lstrip().startswith('"%s":' % d) for d in DUPS)]
    new = '\n'.join(kept)
    after = json.loads(new)  # must still parse
    expected = len(before) - len([d for d in DUPS if d in before])
    if len(after) != expected:
        print('REFUSED: defining.json line removal did not match its parsed keys')
        sys.exit(1)
    if len(kept) != len(lines):
        open(DEFINING, 'w', encoding='utf-8').write(new)
    print('defining rows %d -> %d' % (len(before), len(after)))

    removed = 0
    for d in DUPS:
        p = os.path.join(DISH_DIR, d + '.json')
        if os.path.exists(p):
            os.remove(p)
            removed += 1
    print('dish files removed: %d' % removed)


if __name__ == '__main__':
    main()
