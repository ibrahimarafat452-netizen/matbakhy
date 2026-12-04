import type { Recipe } from '../contract';

type Ing = [name: string, qty: number | null, unit: Recipe['ingredients'][number]['unit'], type: 'selected' | 'pantry' | 'optional'];
type Stp = [text: string, minutes?: number];
function mk(id: string, o: Omit<Recipe, 'id' | 'ingredients' | 'steps' | 'totalTimeMinutes' | 'tips' | 'optionalAdditions'> & { ing: Ing[]; steps: Stp[]; tips?: string[]; add?: string[] }): Recipe {
  const { ing, steps, tips = [], add = [], ...rest } = o;
  return {
    id, ...rest, totalTimeMinutes: rest.prepTimeMinutes + rest.cookTimeMinutes, tips, optionalAdditions: add,
    ingredients: ing.map(([name, quantity, unit, t]) => ({ name, quantity, unit, ingredientType: t, core: t === 'selected', optional: t === 'optional' })),
    steps: steps.map(([instruction, d], i) => ({ order: i + 1, instruction, ...(d ? { durationMinutes: d, timerSeconds: d * 60 } : {}) })),
  };
}

export const MOCK_RECIPES: Recipe[] = [
  mk('mock-shakshuka', {
    name: 'شكشوكة بالطماطم', description: 'بيض على صلصة طماطم حادقة، تتاكل بالعيش السخن.', mealType: 'breakfast', dishType: 'eggs', servings: 2,
    prepTimeMinutes: 10, cookTimeMinutes: 15, difficulty: 'easy', matchStatus: 'fully_matched', matchedIngredients: ['tomato', 'eggs', 'onion', 'garlic', 'pepper'],
    ing: [['طماطم', 4, 'piece', 'selected'], ['بيض', 4, 'piece', 'selected'], ['بصل', 1, 'piece', 'selected'], ['ثوم', 2, 'clove', 'selected'], ['فلفل', 1, 'piece', 'selected'], ['زيت', 3, 'tbsp', 'pantry'], ['ملح', null, 'pinch', 'pantry'], ['كمون', 1, 'tsp', 'pantry'], ['بقدونس', 1, 'handful', 'optional']],
    steps: [['قطّع البصل والفلفل شرائح صغيرة، واهرس الثوم.'], ['سخّن الزيت وحمّر البصل والفلفل لحد ما يدبلوا.', 5], ['ضيف الطماطم المقطعة والملح والكمون، وسيبها تستوي.', 8], ['اعمل أربع حفر في الصلصة وافتح في كل واحدة بيضة.'], ['غطّي الحلة على نار هادية لحد ما البيض يستوي.', 4], ['قدّمها سخنة في نفس الطاسة مع عيش.']],
    tips: ['لو بتحب الصفار سايح، قلّل وقت التغطية.'],
  }),
  mk('mock-koshari', {
    name: 'كشري بيتي', description: 'رز وعدس ومكرونة بصلصة طماطم وتقلية بصل مقرمشة.', mealType: 'lunch', dishType: 'legumes', servings: 4,
    prepTimeMinutes: 20, cookTimeMinutes: 45, difficulty: 'medium', matchStatus: 'needs_small_addition', matchedIngredients: ['rice', 'lentils', 'pasta', 'onion', 'tomato', 'chickpeas'],
    ing: [['رز', 1, 'cup', 'selected'], ['عدس', 1, 'cup', 'selected'], ['مكرونة', 1, 'cup', 'selected'], ['حمص', 1, 'cup', 'selected'], ['بصل', 3, 'piece', 'selected'], ['طماطم', 5, 'piece', 'selected'], ['زيت', 6, 'tbsp', 'pantry'], ['ملح', null, 'pinch', 'pantry'], ['كمون', 1, 'tsp', 'pantry'], ['خل', 2, 'tbsp', 'optional'], ['شطة', 1, 'tsp', 'optional']],
    steps: [['اسلق العدس لحد ما يبقى طري واصفّيه.', 20], ['حمّر البصل المقطع شرائح في زيت كتير لحد ما يبقى دهبي ومقرمش.', 15], ['اسلق المكرونة في مية وملح لحد ما تستوي واصفّيها.', 10], ['اعمل الرز بالعدس في حلة واحدة على نار هادية.', 18], ['اعمل الصلصة: طماطم مهروسة مع ثوم وكمون وخل، وسيبها تتسبك.', 12], ['رتّب الطبقات في الطبق: رز، مكرونة، حمص، صلصة، وبصل فوق.']],
    add: ['خل', 'شطة'], tips: ['البصل المقرمش بيتعمل في الأول وبيتحط في الآخر.'],
  }),
  mk('mock-molokhia', {
    name: 'ملوخية بالفراخ', description: 'ملوخية خضرا بتقلية الثوم والكزبرة وفراخ مسبّكة.', mealType: 'lunch', dishType: 'stew', servings: 4,
    prepTimeMinutes: 20, cookTimeMinutes: 50, difficulty: 'medium', matchStatus: 'fully_matched', matchedIngredients: ['molokhia', 'chicken', 'garlic', 'onion'],
    ing: [['ملوخية', 500, 'g', 'selected'], ['فراخ', 1, 'piece', 'selected'], ['ثوم', 6, 'clove', 'selected'], ['بصل', 1, 'piece', 'selected'], ['سمنة', 2, 'tbsp', 'pantry'], ['كزبرة ناشفة', 1, 'tbsp', 'pantry'], ['ملح', null, 'pinch', 'pantry'], ['ليمون', 1, 'piece', 'optional']],
    steps: [['اسلق الفراخ مع البصل والملح، واحتفظ بالشوربة.', 35], ['صفّي الفراخ وحمّرها في الفرن أو في طاسة.', 10], ['سخّن الشوربة وضيف الملوخية وقلّب على نار هادية.', 8], ['في طاسة صغيرة حمّر الثوم مع الكزبرة في السمنة.', 3], ['حط التقلية على الملوخية وقلّب، وقدّمها مع الفراخ والرز.']],
    tips: ['ما تغطيش الملوخية وهي بتغلي عشان تفضل خضرا.'],
  }),
  mk('mock-rice-chicken', {
    name: 'رز بالفراخ', description: 'رز بصلصة الطماطم والتوابل مع قطع فراخ متحمرة.', mealType: 'lunch', dishType: 'rice', servings: 4,
    prepTimeMinutes: 15, cookTimeMinutes: 40, difficulty: 'easy', matchStatus: 'fully_matched', matchedIngredients: ['chicken', 'rice', 'onion', 'tomato'],
    ing: [['فراخ', 1, 'piece', 'selected'], ['رز', 2, 'cup', 'selected'], ['بصل', 1, 'piece', 'selected'], ['طماطم', 2, 'piece', 'selected'], ['سمنة', 2, 'tbsp', 'pantry'], ['بهارات', 1, 'tsp', 'pantry'], ['ملح', null, 'pinch', 'pantry'], ['زبيب', 1, 'handful', 'optional']],
    steps: [['تبّل الفراخ بالملح والبهارات.'], ['حمّر الفراخ في السمنة من الجهتين.', 10], ['ضيف البصل والطماطم وسيبهم يدبلوا.', 6], ['ضيف الرز المغسول وكوباية ونص مية وقلّب.'], ['غطّي الحلة وسيبها على نار هادية لحد ما الرز يستوي.', 20], ['سيب الحلة ترتاح خمس دقايق وقدّمها.', 5]],
  }),
  mk('mock-lentil', {
    name: 'شوربة عدس بالليمون', description: 'شوربة عدس مضبوطة ناعمة ودافية، مناسبة لأي ليلة بردانة.', mealType: 'dinner', dishType: 'soup', servings: 4,
    prepTimeMinutes: 10, cookTimeMinutes: 30, difficulty: 'easy', matchStatus: 'needs_small_addition', matchedIngredients: ['lentils', 'onion', 'carrot'],
    ing: [['عدس أصفر', 1, 'cup', 'selected'], ['بصل', 1, 'piece', 'selected'], ['جزر', 1, 'piece', 'selected'], ['كمون', 1, 'tsp', 'pantry'], ['ملح', null, 'pinch', 'pantry'], ['ليمون', 1, 'piece', 'optional']],
    steps: [['اغسل العدس وقطّع البصل والجزر.'], ['حمّر البصل والجزر في شوية زيت.', 5], ['ضيف العدس وست كوبايات مية والكمون.'], ['سيبها تغلي وتستوي لحد ما العدس يدوب.', 25], ['اضربها بالخلاط لحد ما تبقى ناعمة، وقدّمها بليمون.']],
    add: ['ليمون'],
  }),
  mk('mock-mahshi', {
    name: 'محشي كوسة', description: 'كوسة محشية رز وأعشاب في صلصة طماطم خفيفة.', mealType: 'lunch', dishType: 'stuffed', servings: 4,
    prepTimeMinutes: 40, cookTimeMinutes: 45, difficulty: 'hard', matchStatus: 'needs_small_addition', matchedIngredients: ['zucchini', 'rice', 'tomato', 'onion'],
    ing: [['كوسة', 10, 'piece', 'selected'], ['رز', 1, 'cup', 'selected'], ['طماطم', 3, 'piece', 'selected'], ['بصل', 1, 'piece', 'selected'], ['بقدونس', 1, 'bunch', 'optional'], ['صلصة طماطم', 2, 'tbsp', 'pantry'], ['ملح', null, 'pinch', 'pantry']],
    steps: [['فضّي الكوسة من جوه بالمخرطة.', 15], ['اخلط الرز مع الطماطم والبصل والأعشاب والملح.'], ['احشي الكوسة بالخليط لحد تلت الحجم.'], ['رصّها في حلة وغطيها بصلصة وشوية مية.'], ['سيبها على نار هادية لحد ما الرز يستوي.', 40]],
    add: ['بقدونس'], tips: ['ما تملاش الكوسة لآخرها عشان الرز بيكبر.'],
  }),
  mk('mock-bechamel', {
    name: 'مكرونة بالبشاميل', description: 'مكرونة وطبقة لحمة مفرومة وبشاميل كريمي بوش دهبي.', mealType: 'dinner', dishType: 'pasta', servings: 6,
    prepTimeMinutes: 25, cookTimeMinutes: 50, difficulty: 'medium', matchStatus: 'needs_small_addition', matchedIngredients: ['pasta', 'minced_beef', 'milk', 'onion', 'flour'],
    ing: [['مكرونة', 500, 'g', 'selected'], ['لحمة مفرومة', 300, 'g', 'selected'], ['لبن', 1, 'l', 'selected'], ['دقيق', 4, 'tbsp', 'selected'], ['بصل', 1, 'piece', 'selected'], ['سمنة', 3, 'tbsp', 'pantry'], ['ملح', null, 'pinch', 'pantry'], ['جبنة رومي', 1, 'cup', 'optional']],
    steps: [['اسلق المكرونة نص سلقة واصفّيها.', 8], ['حمّر البصل واللحمة المفرومة مع الملح.', 12], ['اعمل البشاميل: دوّب السمنة وقلّب الدقيق وضيف اللبن شوية شوية.', 10], ['رتّب نص المكرونة في صينية، فوقها اللحمة، وغطيها بالباقي.'], ['اسكب البشاميل فوقها وزيّنها بالجبنة.'], ['ادخلها فرن سخن لحد ما وشها يحمّر.', 30]],
    add: ['جبنة رومي'],
  }),
  mk('mock-omelette', {
    name: 'أومليت بالجبنة والمشروم', description: 'أومليت رقيق وطري محشي جبنة ومشروم، جاهز في عشر دقايق.', mealType: 'breakfast', dishType: 'eggs', servings: 1,
    prepTimeMinutes: 5, cookTimeMinutes: 6, difficulty: 'easy', matchStatus: 'fully_matched', matchedIngredients: ['eggs', 'mushroom', 'white_cheese'],
    ing: [['بيض', 3, 'piece', 'selected'], ['مشروم', 5, 'piece', 'selected'], ['جبنة بيضاء', 3, 'tbsp', 'selected'], ['زيت', 1, 'tbsp', 'pantry'], ['ملح', null, 'pinch', 'pantry'], ['فلفل أسود', null, 'pinch', 'pantry']],
    steps: [['قطّع المشروم شرائح وحمّره دقيقتين في طاسة.', 2], ['اخفق البيض مع الملح والفلفل.'], ['صب البيض في طاسة سخنة بشوية زيت.', 2], ['حط المشروم والجبنة على نص الأومليت.'], ['اقلب الطرف التاني وسيبه نص دقيقة وقدّمه.', 1]],
  }),
];
