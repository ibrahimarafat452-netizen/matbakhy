"""Build src/data/health.json from the reviewed classification workbook.

main 2026-12-08 (Ibrahim): the classification ships as repo data, never as an xlsx read at runtime.

Usage:
    python3 scripts/build-health-data.py /downloads/sundus-health-classification-v3.xlsx

The workbook is the source of truth for the verdict and the words; this script only copies them. What it guarantees,
and what tests/unit/health-data.test.ts re-checks on the generated file:
  - every dish has a verdict (صحي / صحي بشروط / مش صحي),
  - a dish never carries more than three conditions,
  - the per-dish texts (column L) and the codes (column N) line up one for one, in the same order,
  - every code used is in the dictionary (قاموس الشروط), so the app never shows an unknown code.
The verdict is read from «الأطباق» column K and cross-checked against «أرقام الحساب» column C; the two must agree.
"""
import json
import sys

import openpyxl

VERDICTS = {'صحي': 'healthy', 'صحي بشروط': 'conditional', 'مش صحي': 'unhealthy'}

# Where a condition is shown (main 2026-12-08, agreed with Ibrahim):
#   qty    -> next to the ingredient it names, in the ingredient line
#   method -> above the cooking steps
#   other  -> the line above the ingredients
QTY = {'CARB', 'BREAD', 'MEATQ', 'FAT', 'CREAM', 'SUGAR', 'SALT', 'NUTS', 'MAYO', 'ONION', 'PORTS', 'PORTC', 'PORTP'}
METHOD = {'OVEN', 'CHAR', 'SKIN', 'TRIM', 'SKIM', 'DESALT', 'LEAN', 'RAW'}


def place(code: str) -> str:
    return 'qty' if code in QTY else 'method' if code in METHOD else 'other'


def main(path: str, out: str) -> None:
    wb = openpyxl.load_workbook(path, data_only=True)
    dictionary = {}
    for row in wb['قاموس الشروط'].iter_rows(min_row=2, values_only=True):
        if not row or not row[0]:
            continue
        dictionary[str(row[0]).strip()] = {'example': (row[1] or '').strip(), 'meaning': (row[2] or '').strip()}

    dishes = {}
    counts = {'healthy': 0, 'conditional': 0, 'unhealthy': 0}
    for row in wb['الأطباق'].iter_rows(min_row=2, values_only=True):
        if not row or not row[1]:
            continue
        code = str(row[1]).strip()
        verdict_ar = (row[10] or '').strip()
        if verdict_ar not in VERDICTS:
            raise SystemExit(f'{code}: unknown verdict {verdict_ar!r}')
        texts = [t.strip() for t in (row[11] or '').split('|') if t.strip()]
        codes = [c.strip() for c in (row[13] or '').split(',') if c.strip()]
        if len(texts) != len(codes):
            raise SystemExit(f'{code}: {len(texts)} texts vs {len(codes)} codes')
        if len(codes) > 3:
            raise SystemExit(f'{code}: {len(codes)} conditions (max 3)')
        for c in codes:
            if c not in dictionary:
                raise SystemExit(f'{code}: code {c} is not in the dictionary')
        verdict = VERDICTS[verdict_ar]
        counts[verdict] += 1
        entry = {'v': verdict}
        if codes:
            entry['c'] = codes
            entry['t'] = texts
        dishes[code] = entry

    calc = {}
    for row in wb['أرقام الحساب'].iter_rows(min_row=2, values_only=True):
        if not row or not row[0]:
            continue
        calc[str(row[0]).strip()] = VERDICTS.get((row[2] or '').strip())
    for code, entry in dishes.items():
        if calc.get(code) != entry['v']:
            raise SystemExit(f'{code}: «الأطباق» says {entry["v"]}, «أرقام الحساب» says {calc.get(code)}')

    data = {
        'source': path.rsplit('/', 1)[-1],
        'counts': counts,
        'codes': {c: {'place': place(c), 'example': d['example'], 'meaning': d['meaning']} for c, d in sorted(dictionary.items())},
        'dishes': dict(sorted(dishes.items())),
    }
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=0, separators=(',', ':'))
        f.write('\n')
    print(json.dumps({'out': out, 'dishes': len(dishes), **counts, 'codes': len(dictionary)}, ensure_ascii=False))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'src/data/health.json')
