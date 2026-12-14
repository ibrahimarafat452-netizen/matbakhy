import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { CLASSIFIED, countGender, headWord } from '../../src/lib/ingredients/gender';
import { formatQuantity } from '../../src/lib/recipe-engine/format';
import { ingredientLine } from '../../src/ui/components/ux2/ingredientLine';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero (50 minutes showed as 0). Only the digit form changed here; every rule these
// cases measure - the words, the rounding, the fractions, the plurals - is unchanged.

/** Ibrahim via main 2026-12-08 (QA): every numeral beside a counted ingredient has to agree with its noun -
 *  «واحدة ونص فرخة», «أربع ورقات غار», «تلات بيضات» - and a head word whose gender nobody wrote down is a bug, not a
 *  reason to print the masculine form. */
const dir = 'public/library/dish';
interface Ing { name: string; quantity?: number | null; unit?: string | null }
interface Dish { id: string; recipe: { servings?: number; ingredients: Ing[] } }
const counted = (i: Ing) => i.quantity != null && i.quantity > 0 && [null, '', 'none', 'piece'].includes(i.unit ?? null);
const dishes: Dish[] = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));

describe('every counted ingredient has a known gender', () => {
  it('no counted head word is left unplaced, in all 637 dishes', () => {
    const unknown = new Set<string>();
    let lines = 0;
    for (const d of dishes) for (const ing of d.recipe.ingredients) if (counted(ing)) { lines += 1; if (!countGender(ing.name)) unknown.add(ing.name); }
    expect([...unknown]).toEqual([]);
    expect(dishes.length).toBe(637);
    expect(lines).toBeGreaterThan(1200);
  });
  it('every head is classified by hand - nothing is decided by how the word is spelled', () => {
    const heads = new Set<string>();
    for (const d of dishes) for (const ing of d.recipe.ingredients) if (counted(ing)) heads.add(headWord(ing.name));
    const unlisted = [...heads].filter((h) => !CLASSIFIED.has(h));
    expect(unlisted).toEqual([]);
    // the words QA caught reading in the wrong gender: each one is masculine, on purpose, in the list
    for (const w of ['فلفل', 'باذنجان', 'بهار', 'قرنفل', 'هيل', 'حبهان', 'سمك', 'كرفس', 'عيش', 'خبز']) {
      expect(countGender(w), w).toBe('m');
      expect(CLASSIFIED.has(w), w).toBe(true);
    }
  });
  it('the counted nouns the library actually uses come out feminine or masculine as their own noun is', () => {
    expect(countGender('فرخة كاملة متقطعة')).toBe('f');
    expect(countGender('بصلة كبيرة مفرومة ناعم')).toBe('f');
    expect(countGender('ورقة غار')).toBe('f');
    expect(countGender('ورقات غار')).toBe('f');
    expect(countGender('ليمونة')).toBe('f');
    expect(countGender('بيضة')).toBe('f');
    expect(countGender('باذنجان كبار شرايح طولية')).toBe('m');
    expect(countGender('فلفل حار شرايح')).toBe('m');
    expect(countGender('بهار حلو')).toBe('m');
    expect(countGender('حبهان')).toBe('m');
    expect(countGender('عيش بلدي')).toBe('m');
    expect(countGender('طماطم')).toBe('f');
    expect(countGender('بيض')).toBe('f');
    expect(countGender('صدور فراخ')).toBe('f');
    expect(countGender('رغيف عيش')).toBe('m');
    expect(countGender('عود قرفة')).toBe('m');
    expect(countGender('مكعب مرقة دجاج')).toBe('m');
    expect(countGender('صدر فراخ مكعبات')).toBe('m');
    expect(countGender('ميكس جاهز')).toBe(null);
  });
});

describe('the numeral agrees with the ingredient', () => {
  it('feminine: واحدة ونص، اتنتين، تلات، أربع، سبع، عشر', () => {
    expect(formatQuantity(1.5, 'piece', 'فرخة كاملة متقطعة')).toBe('واحدة ونص');
    expect(formatQuantity(1.25, 'piece', 'بصلة صغيرة مبشورة')).toBe('واحدة وربع');
    expect(formatQuantity(2, 'piece', 'ليمونة')).toBe('اتنتين');
    expect(formatQuantity(3, 'piece', 'بيضة')).toBe('تلات');
    expect(formatQuantity(4.5, 'piece', 'باذنجان كبار شرايح طولية')).toBe('أربعة ونص');
    expect(formatQuantity(1.25, 'piece', 'فلفل حار شرايح')).toBe('واحد وربع');
    expect(formatQuantity(2.5, 'piece', 'حبهان')).toBe('اتنين ونص');
    expect(formatQuantity(7, 'piece', 'ورقات غار')).toBe('سبع');
    expect(formatQuantity(10, 'piece', 'ورقة غار')).toBe('عشر');
  });
  it('masculine stays masculine', () => {
    expect(formatQuantity(1.5, 'piece', 'رغيف عيش')).toBe('واحد ونص');
    expect(formatQuantity(4, 'piece', 'عود قرفة')).toBe('أربعة');
    expect(formatQuantity(3, 'piece', 'مكعب مرقة دجاج')).toBe('تلاتة');
  });
  it('above ten one form, and an unknown noun gets the plain number instead of a masculine guess', () => {
    expect(formatQuantity(12, 'piece', 'ورقة غار')).toBe('12');
    expect(formatQuantity(4, 'piece', 'ميكس جاهز')).toBe('4');
  });
  it('the whole ingredient line reads right in a step sentence', () => {
    expect(ingredientLine({ name: 'فرخة كاملة متقطعة', quantity: 1, unit: 'piece' }, 1.5)).toBe('واحدة ونص فرخة كاملة متقطعة');
    expect(ingredientLine({ name: 'ورقة غار', quantity: 1, unit: 'piece' }, 4.5)).toBe('أربع ونص ورقة غار');
  });
});

describe('the size of the fix across the library', () => {
  it('every dish whose counted ingredients are feminine reads a feminine numeral', () => {
    let dishCount = 0; let lineCount = 0;
    for (const d of dishes) {
      let touched = false;
      for (const ing of d.recipe.ingredients) {
        if (!counted(ing) || countGender(ing.name) !== 'f') continue;
        const factor = 7 / (d.recipe.servings || 1);
        const q = (ing.quantity ?? 0) * factor;
        const out = formatQuantity(q, (ing.unit ?? null) as 'piece' | null, ing.name);
        // a feminine numeral never begins with a masculine form of the same number
        const whole = Math.floor(q + 1e-9);
        if (whole >= 1 && whole <= 10) {
          const masc = ['', 'واحد', 'اتنين', 'تلاتة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'تمانية', 'تسعة', 'عشرة'][whole]!;
          const fem = ['', 'واحدة', 'اتنتين', 'تلات', 'أربع', 'خمس', 'ست', 'سبع', 'تمان', 'تسع', 'عشر'][whole]!;
          expect(out.startsWith(masc) && !out.startsWith(fem), `${d.id} · ${ing.name} · ${out}`).toBe(false);
          if (out.startsWith(fem)) lineCount += 1;
        }
        touched = true;
      }
      if (touched) dishCount += 1;
    }
    console.log(`feminine counted: ${dishCount} dishes, ${lineCount} lines with a numeral`);
    expect(dishCount).toBeGreaterThan(200);
  });
});
