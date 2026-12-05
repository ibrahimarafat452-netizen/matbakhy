/** Hand-written display names for the few dishes whose full name cannot fit a card even at four lines and the 14 px floor.
 *  The library keeps the full name everywhere else - the dish sheet header, search, favourites, history, the story - and a
 *  card is the only place this shorter label is used. Measured 2026-12-05 on the live card: 92 px of text, 4 lines, 14 px. */
export const SHORT_NAMES: Record<string, string> = {
  'mt-055': 'بيض بالبسطرمة والطماطم',
  'mt-075': 'فراخ بالليمون والخردل',
  'mt-079': 'لحمة مفرومة حارة بالطماطم',
  'tb-112': 'تشيلي بالفاصوليا واللحمة',
  'lt-007': 'موروز أرز بالفاصوليا',
  'mt-062': 'شكشوكة بالسجق والفلفل',
  'tb-102': 'شوربة العدس الأحمر',
};

/** The card's title: the short display name when one exists, otherwise the dish's own name. */
export function cardTitle(dish: { id?: string; name: string }): string {
  const short = dish.id ? SHORT_NAMES[dish.id] : undefined;
  return short ?? dish.name;
}
