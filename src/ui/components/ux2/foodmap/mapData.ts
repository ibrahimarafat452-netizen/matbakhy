/** Food map (UX2). One entry per governorate dish; the map grows with this list (add an entry, the page gets longer).
 *  Stories are told as plain spoken tales; shaky origins are told as «بيتقال».
 *  Sources stay as data and are never shown in the UI. Content is staging content until the owner approves the texts. */
export interface MapDish { id: string; dishId: string; gov: string; dish: string; /** station group: cx = centre x, cy = centre of the painted plate (map px, 1170 wide). Island art = /art/map/patch-<id>.webp (700x500, transparent): the artwork agent can replace these files 1:1; the group itself is fixed-size CSS px */ cx: number; cy: number; /** 1..5: the order the trail visits the stops */ stop: number; story: string[]; sources: string[] }

/** every dish here exists in the library (dishId), so «نطبخها» always reaches its steps */
export const MAP_DISHES: MapDish[] = [
  { id: 'alex', dishId: 'eg-028', gov: 'الإسكندرية', dish: 'كبدة إسكندراني', cx: 388, cy: 847, stop: 1, story: [
    'في إسكندرية سنة 1936، ولد اسمه زيادة وقف جنب أبوه وإخواته توفيق ويونس وغريب، قدام عربية كبدة صغيرة جنب شارع البورصة.',
    'الساندوتش بقرش، والريحة مالية الشارع. والناس بتيجي.',
    'العربية كبرت وبقت محل، واتسمى على أخوه غريب: «أبو غريب». وبيقولوا إنه عمره ما اتباع، وفضل ملك الحاج زيادة.',
    'وإسكندرانية كتير لحد النهارده ما يفطروش في رمضان إلا بعد ما ياكلوا كبدة على السحور. عادة قديمة، والريحة هي هي.',
  ], sources: ['مكتبة الإسكندرية (bibalex.org alexmed، أبو غريب)', 'اليوم السابع 2022'] },
  { id: 'damietta', dishId: 'eg-034', gov: 'دمياط', dish: 'كفتة جمبري دمياطية', cx: 320, cy: 1740, stop: 2, story: [
    'صياد في دمياط رجع من البحر بدري، ولقى أمه في المطبخ بتجهز طعمية للغداء.',
    'بيقولوا إن الدمايطة هم أول ناس عملوا الفول المدمس والطعمية. والطعمية عندهم كانت من الفول، ببصل وخضرة، وخلاص.',
    'بس الصياد كان معاه جمبري. وبيتقال إن من هنا جت الفكرة: ليه الطعمية ما تبقاش بطعم البحر؟',
    'وبقت كفتة الجمبري. ودمياط لسه بتحكيها لحد النهارده، وكل بيت فيها بيحلف إن بتاعه أحلى.',
  ], sources: ['المصري اليوم 2020 (عباس الطرابيلي)'] },
  { id: 'monufia', dishId: 'eg-091', gov: 'المنوفية', dish: 'فطير مشلتت', cx: 890, cy: 2345, stop: 3, story: [
    'الفطير ده أقدم من كل اللي حواليك. المصريين القدام كانوا يسموه «الملتوت»، وبيقولوا إنه كان بيتحط قرابين في المقابر والمعابد.',
    'ومرت آلاف السنين، وبقى أكلة الفرحة: صباحية العروس. صينية الفطير تدخل البيت، والعيلة كلها تتلم حواليها.',
    'والمنوفية مشهورة بيه. وفي ستات في شبين الكوم بيخبزوه ويبعتوه لمحافظات تانية، وفيهم واحدة، أم علاء، عملت كده من حوالي 60 سنة.',
    'يعني الأكلة اللي كانت للآلهة، بقت تتبعت بالبريد لحبايبك.',
  ], sources: ['الأهرام 2026', 'اليوم السابع 2017', 'فيتو 2022', 'ويكيبيديا'] },
  { id: 'cairo', dishId: 'eg-001', gov: 'القاهرة', dish: 'كشري', cx: 314, cy: 2960, stop: 4, story: [
    'واحد قاعد في عربية كشري في وسط البلد بيسأل البياع: «هو الكشري ده مصري ولا إيه؟»',
    'البياع يضحك. ويقوله إن ناس بتقول هندي. ابن بطوطة كتب عن أكلة في الهند اسمها «كشري».',
    'وفي حد تاني بيحكي إنه جه سنة 1914 مع الجنود الهنود، والمصريين زودوا عليه لحد ما بقى بتاعهم.',
    'وفي باحثة بتقول لأ، ده اتعمل عندنا في الخمسينات ومجاش من الهند.',
    'محدش حسمها. وفي ديسمبر 2025 اليونسكو كتبته في التراث، وهو مش فارق معاه بيجي منين.',
  ], sources: ['الجزيرة نت 2019 و2025', 'مصراوي 2024', 'مونت كارلو الدولية 2024'] },
  { id: 'aswan', dishId: 'eg-111', gov: 'أسوان', dish: 'ويكة نوبية', cx: 828, cy: 3620, stop: 5, story: [
    'أول يوم رمضان في النوبة. قبل المغرب بشوية، الشارع كله بيتحرك.',
    'كل بيت بيطلع صينيته ويحطها في الشارع، والويكة على السفرة من أول أيام الشهر. وبيقولوا إن النوبة القديمة كان فيها كده: الصواني كلها في نص الشارع.',
    'والكل بيقعد ياكل مع بعض، ومحدش عارف الأكل ده طالع من أنهي بيت. كل البيوت بقت بيت واحد.',
    'وأهل النوبة لسه بيحبوا يحكوا عن اللمّة دي، حتى لو الشارع اتغير.',
  ], sources: ['الوطن 2021', 'المصري اليوم 2011'] },
];
/** The river centre line the dots follow, in map px (measured on the calm background). */
/** The trail the dots follow: the Nile, in map px. It starts in the sea channel between the two
 *  northern islands and keeps to open water the whole way down, so it never crosses an island or a pill. */
export const TRAIL: Array<[number, number]> = [
  [616, 600], [657, 660], [705, 720], [736, 780], [757, 840],
  [776, 900], [776, 960], [758, 1020], [727, 1080], [674, 1140],
  [602, 1200], [548, 1260], [532, 1320], [536, 1380], [554, 1440],
  [590, 1500], [629, 1560], [667, 1620], [706, 1680], [740, 1740],
  [754, 1800], [746, 1860], [726, 1920], [695, 1980], [654, 2040],
  [608, 2100], [563, 2160], [528, 2220], [507, 2280], [497, 2340],
  [492, 2400], [498, 2460], [520, 2520], [552, 2580], [586, 2640],
  [620, 2700], [645, 2760], [664, 2820], [690, 2880], [720, 2940],
  [728, 3000], [704, 3060], [664, 3120], [621, 3180], [572, 3240],
  [526, 3300], [486, 3360], [452, 3420],
];

/** the drawn map is one picture, two slices stacked: 1170 x 3860 map pixels (from a 1170 x 4767 source). Anchors are patch centres in those pixels. */
export const MAP_W = 1170;
export const MAP_PX_H = 3860;

/** the shelf entry stays hidden until the owner approves the map look and the story texts */
export const MAP_ENTRY_OPEN = true;
