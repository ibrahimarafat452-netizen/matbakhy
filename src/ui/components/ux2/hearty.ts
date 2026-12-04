/** «سفرة» anchors. Lunch/dinner/any = the strong, filling dish families (غدا محترم), never a breakfast/snack dish. Light, fried, soup, egg, sandwich, dip, salad, dessert, pastry and side dishes are out. Breakfast = legumes only (فول، طعمية، بصارة): eggs, fried, sandwich and pastry alone are not a spread. */
const HEARTY = new Set(['stew', 'rice', 'grill', 'stuffed', 'fish', 'pasta', 'legumes']);
export const isHearty = (r: { dishType?: string; mealType?: string }, requested?: string): boolean =>
  requested === 'breakfast'
    ? r.dishType === 'legumes' && r.mealType === 'breakfast'
    : HEARTY.has(r.dishType ?? '') && r.mealType !== 'snack' && r.mealType !== 'breakfast';
