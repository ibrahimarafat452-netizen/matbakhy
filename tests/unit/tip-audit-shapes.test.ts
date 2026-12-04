import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';

// scripts/tip-audit.py ranks tips that name a food their own dish never mentions. Almost everything it used
// to rank was not a missing ingredient at all: a verb (حمّص to toast, سلق to boil), a generic noun (صلصة any
// sauce, عجين any dough, ورق paper), an adjective (ناشف dry, خشن coarse) or just the definite article. This
// pins that shape so a lexicon change that brings it back fails the suite, and pins one real hit so the
// audit cannot be quieted by making it match nothing.
const probe = `
import importlib.util, json
spec = importlib.util.spec_from_file_location('tipaudit', 'scripts/tip-audit.py')
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)
lex = audit.build_lexicon(open('src/lib/ingredients/taxonomy.ts', encoding='utf-8').read())
own = set(audit.words('بيض سبانخ ثوم زيت ملح عيش حمص ليمون كوسة باذنجان مكسرات رز بصلة طماطم'))
quiet = [
    'حمّص العيش في الفرن لحد ما يبقى قرمشة',
    'سلّق الكوسة 5 دقايق وصفّيها',
    'اعمل حفر في صلصة الشكشوكة المتسبكة',
    'افرد عجين المرقوق رقيق وانزّله ورقة ورقة',
    'صفّيه على ورق مطبخ',
    'الرز لسه ناشف شوية',
    'اسلق الحمص لحد ما يطرى قبل الشوربة',
    'سيبها في الليمون ساعة قبل الشوي',
    'قطّع البصل شرايح وحمّره',
    'شيل الرغوة البيضا من الوش',
]
out = {
    'flagged': [[t, audit.missing_entities(t, own, lex)] for t in quiet if audit.missing_entities(t, own, lex)],
    'real': audit.missing_entities('ضيف المشروم فوق الوش', own, lex),
}
print(json.dumps(out, ensure_ascii=False))
`;

type Probe = { flagged: [string, string[]][]; real: string[] };
let probeResult: Probe | undefined;

function runProbe(): Probe {
  if (!probeResult) {
    probeResult = JSON.parse(execFileSync('python3', ['-c', probe], { encoding: 'utf8' })) as Probe;
  }
  return probeResult;
}

describe('dish tips vs their own dish', () => {
  it('does not flag a verb, a generic word, an adjective or an article as a missing ingredient', () => {
    expect(runProbe().flagged).toEqual([]);
  });

  it('still flags a tip that names a food the dish never uses', () => {
    expect(runProbe().real).toEqual(['mushroom']);
  });
});
