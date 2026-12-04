import { describe, expect, it } from 'vitest';
import { buildUserPrompt } from '../../functions/_lib/prompt';
import { validBody } from '../helpers/stubs';
describe('dish-by-name prompt', () => {
  for (const compact of [false, true])
    it(`tells the model empty ingredients are intentional (compact=${compact})`, () => {
      const request: any = validBody({ ingredients: [], mode: 'dish', dishName: 'ممبار محشي بالأرز', mealType: 'any', count: 1 });
      expect(buildUserPrompt({ request, count: 1, attempt: 1 } as any, compact)).toContain('EMPTY on purpose');
    });
});
