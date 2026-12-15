// All user-facing text lives here. Egyptian Arabic, short and warm.
import { appConfig } from '@/app/config';

/** Arabic-Indic digits for counts (main 2026-12-05): «٣ أفراد»، «٣٥ دقيقة». */
/* Ibrahim via main 2026-12-15: the Arabic-Indic digits are mapped here by hand, not left to toLocaleString('ar-EG').
   The old call depends on the browser's own ICU data, which is not guaranteed to give ٠١٢٣ on every phone; this
   one gives the same digits everywhere, so a time can never appear in Latin numerals on one card and Arabic on the next. */
export const arNum = (n: number): string => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!);
/** «قطعة» for a dish sold by the piece, «فرد» for the rest (item 9). */
export const pieceLabel = (n: number): string => (n === 1 ? 'قطعة واحدة' : n === 2 ? 'قطعتين' : `${arNum(n)} ${n <= 10 ? 'قطع' : 'قطعة'}`);

export const APP_NAME: string = appConfig.name;
export const S = {
  app: { name: APP_NAME, tagline: 'النهارده هتاكل إيه؟', demo: 'عرض تجريبي', credit: 'تم الإنشاء بواسطة المهندس إبراهيم عرفات' },
  nav: { home: 'الرئيسية', favorites: 'المفضلة', history: 'آخر وصفات', settings: 'الإعدادات', back: 'رجوع' },
  common: {
    ok: 'تمام', fewer: 'قلّل عدد الأفراد', more: 'زوّد عدد الأفراد', cancel: 'إلغاء', delete: 'مسح', clearAll: 'مسح الكل', undo: 'تراجع', close: 'اقفل', closeBackdrop: 'اقفل', retry: 'جرّب تاني', edit: 'تعديل',
    minutes: 'دقيقة', persons: 'أشخاص', person: 'شخص', share: 'شاركها', shareCopied: 'اتنسخ اللينك', yes: 'أيوه', no: 'لأ',
    loadingImg: 'الصورة مش راضية تفتح',
  },
  home: {
    greet: (h: number) => (h >= 5 && h < 12 ? 'صباح الخير' : 'مساء الخير'),
    headline: 'النهارده هتاكل إيه؟', sub: 'قولنا عندك إيه في المطبخ، وإحنا نطلعلك أكلة حلوة.', cta: 'يلا نختار المكونات',
    meal: 'الوجبة', have: 'عندك إيه؟', haveEmpty: 'لسه مفيش حاجة... يلا نبدأ', addIngredients: 'ضيف مكونات',
    count: (n: number) => (n === 1 ? 'مكون واحد' : n === 2 ? 'مكونين' : n <= 10 ? `${n} مكونات` : `${n} مكون`),
    forHowMany: 'هتطبخ لكام فرد؟', prefs: 'تفضيلات', optional: 'اختياري',
    suggest: 'اقترحلي أكلات', needIngredients: 'اختار مكون واحد على الأقل الأول', quotaLeft: (n: number, of: number) => `متبقي لك النهارده ${n} من ${of}`, footerCredit: 'تم الإنشاء بواسطة المهندس إبراهيم عرفات',
    plate: (i: number) => `طبق ${i}`,
  },
  meals: { breakfast: 'فطار', lunch: 'غداء', dinner: 'عشاء', snack: 'لقمة خفيفة', dessert: 'حلويات', pickles: 'مخللات', any: 'أي وقت' },
  prefs: { healthy: 'صحي', quick: 'سريعة', complete: 'سفرة كاملة' },
  /** The reviewed health word (owner rule, Ibrahim via main 2026-12-08): «بشروط» on the card, the same word and the
   *  reviewed sentences on the dish page. None of it is shown while the «صحي» filter is off. */
  health: { badge: 'بشروط', conditions: 'الأكلة دي بشروط', beforeSteps: 'اعملها كده', onIngredient: 'بشروط' },
  ingredients: {
    title: 'اختار المكونات', search: 'دوّر على مكون', usual: 'مكوناتي المعتادة', restore: 'رجّع آخر اختيار',
    restored: 'رجّعنالك آخر اختيار', usualAdded: 'ضفنا مكوناتك المعتادة', usualEmpty: 'لسه مفيش مكونات معتادة. حدّدها من الإعدادات.',
    noLast: 'مفيش اختيار قديم نرجّعه', add: 'أضف مكون', addPlaceholder: 'اكتب اسم المكون', addBtn: 'ضيف',
    dup: 'المكون ده موجود عندك أصلًا', basket: (n: number) => (n === 1 ? 'مكون واحد' : n === 2 ? 'مكونين' : n <= 10 ? `${n} مكونات` : `${n} مكون`), basketOpen: 'افتح السلة', basketEmpty: 'السلة فاضية',
    remove: (n: string) => `شيل ${n}`, noResults: 'مفيش مكون بالاسم ده', noResultsHint: 'تقدر تضيفه بنفسك من تحت.', added: (n: string) => `ضفنا ${n}`,
    categories: { vegetables: 'خضار', protein: 'بروتين', carbs: 'نشويات', dairy: 'ألبان', extras: 'إضافات' },
  },
  loading: { title: 'جاري تحضير الأكلة', cancel: 'إلغاء', verify: 'سندس محتاجة تتأكد إنك مش روبوت. دوس على المربع اللي تحت', msgs: ['بنفتش في مكوناتك…', 'بنقلّب في الوصفات…', 'الطاسة على النار…'] },
  results: {
    title: 'اقتراحات النهارده', closestTitle: 'أقرب اختيارات ليك', another: 'اقترح غيرهم', changeIngredients: 'غيّر المكونات', changeServings: 'عدد الأفراد',
    swap: 'بدّلها', matchFull: 'بالمكونات اللي عندك', matchPartial: 'محتاجة إضافة بسيطة', shopping: 'محتاجة تسوق', fullWhy: 'كل المكونات الأساسية موجودة عندك.',
    partialWhy: (x: string) => `محتاج بس: ${x}.`, // main 2026-12-05: Arabic-Indic digits here and in mins() too - the cook counter, the dish page and the card time
    // were the last western digits a cook could see.
    servings: (n: number) => (n === 1 ? 'فرد واحد' : n === 2 ? 'فردين' : `${arNum(n)} ${n <= 10 ? 'أفراد' : 'فرد'}`), mins: (n: number) => { if (n < 100) return `${arNum(n)} دقيقة`; const h = Math.floor(n / 60), r = n % 60; const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? `${arNum(h)} ساعات` : `${arNum(h)} ساعة`; return r === 0 ? hs : r === 30 ? `${hs} ونص` : `${hs} و${arNum(r)} دقيقة`; },
    difficulty: { easy: 'سهلة', medium: 'متوسطة', hard: 'محتاجة تركيز' }, save: 'ضيفها للمفضلة', saved: 'اتحفظت في المفضلة',
    servingsSheet: 'هتطبخ لكام فرد؟',
  },
  update: { text: `فيه نسخة جديدة من ${APP_NAME}`, go: 'حدّث' },
  offlineBanner: 'مفيش نت دلوقتي، بس «فاجئني» والوصفات المحفوظة شغالين.',
  welcome: { title: `أهلاً بيك في ${APP_NAME}!`, bubble: 'أهلاً بيك! أنا سندس', text: (n: number) => `قول لي عندك إيه في التلاجة، وأنا هطلعلك أكلة حلوة على قدها. وفيه ${n} وصفة جديدة كل يوم.`, go: 'يلا نبدأ', note: 'بدون تسجيل، جرّب على طول.' },
  errors: {
    generic: { title: 'حصلت مشكلة', text: 'مش قادرين نجيب اقتراحات دلوقتي، جرّب تاني.', action: 'جرّب تاني' },
    offline: { title: 'مفيش اتصال بالنت', text: 'اتأكد من النت وجرّب تاني.', action: 'جرّب تاني' },
    noRecipes: { title: 'مفيش أكلة بالمكونات دي', text: 'ضيف مكون أساسي زي فراخ أو بصل وجرّب تاني.', action: 'ضيف مكونات', hint: 'أو جرّب «فاجئني» من المطبخ' },
    quota: { title: 'خلّصت اقتراحات النهارده', text: 'اقتراحات النهارده خلصت، وبعد نص الليل بترجع من الأول، ومستنيك بكرة بأكلات جديدة.', action: 'افتح المفضلة' },
    rateGlobal: { title: 'الخدمة زحمة النهارده', text: 'الاقتراحات اليومية للكل خلصت. جرّب تاني بكرة، ووصفاتك المحفوظة معاك.', action: 'افتح المفضلة' },
    rateIp: { title: 'الشبكة دي خلّصت اقتراحاتها النهارده', text: 'الشبكة اللي إنت عليها وصلت لحد اقتراحاتها النهارده، وده مش حد موبايلك. جرّب شبكة تانية أو استنى بعد نص الليل.', action: 'افتح المفضلة' },
    // Ibrahim 2026-12-07 (via main): the same words everywhere the human check is what failed - never a second wording
    challenge: { title: 'محتاجين نتأكد إنك مش روبوت. دوس حاول تاني', text: '', action: 'حاول تاني' },
    rateBurst: { title: 'استنى لحظة', text: 'طلبات كتير ورا بعض. استنى دقيقة وجرّب تاني.', action: 'جرّب تاني' },
    busy: { title: 'سندس مشغولة أوي النهارده', text: 'جرّب بعد الساعة 2 بليل، ووصفاتك المحفوظة معاك.', action: 'جرّب تاني' },
    unavailable: { title: 'حصلت مشكلة', text: 'جرّب تاني بعد شوية.', action: 'جرّب تاني' },
    quotaText: () => 'اقتراحات النهارده خلصت، وبعد نص الليل بترجع من الأول، ومستنيك بكرة بأكلات جديدة.',
    pressure: 'المطبخ زحمة شوية النهارده، بس مكانك محجوز، اطلب وصفتك الأولى وهنحضرها ليك على مهلك.',
    notFound: { title: 'الوصفة مش موجودة', text: 'يمكن اتمسحت أو اللينك غلط.', action: 'ارجع للرئيسية' },
    notFoundPage: { title: 'الصفحة مش موجودة', text: 'يمكن اللينك غلط أو الصفحة اتشالت.', action: 'ارجع للرئيسية' },
  },
  detail: {
    servings: 'عدد الأشخاص', servingsNote: 'الكميات المكتوبة للعدد الأساسي', ingredients: 'المكونات', have: 'عندك', pantry: 'من أساسيات المطبخ',
    optional: 'اختياري', ready: (a: number, b: number) => `جهزت ${a} من ${b}`, steps: 'الخطوات', start: 'ابدأ الطبخ', timer: 'ابدأ المؤقت',
    timerPause: 'وقّف', timerReset: 'من الأول', tips: 'نصيحة', optionalBadge: 'اختياري',
    meatOptional: 'اللحمة اختيارية', meatOptionalNote: 'ممكن تتعمل من غير لحمة على حسب رغبتك.',
    report: 'في غلطة؟', reportTitle: 'قول لي إيه الغلطة', reportPlaceholder: 'مثال: الملح كتير، أو خطوة مش واضحة…',
    reportSend: 'ابعت', reportDone: 'وصلت ملاحظتك، شكرًا', reportFail: 'مقدرناش نبعت. جرّب تاني.',
  },
  cook: {
    progress: 'تقدم الخطوات',
    next: 'اللي بعدها', finishCta: 'خلّصت', prev: 'اللي قبلها', timerBelow: 'المؤقت تحت', exit: 'خروج', exitTitle: 'تخرج من الطبخ؟', exitText: 'هترجع للوصفة وتكمل وقت ما تحب.', stay: 'كمّل طبخ',
    leave: 'اخرج', step: (a: number, b: number) => `خطوة ${a} من ${b}`, rate: 'قيّم الأكلة', done: 'بالهنا والشفا', doneText: 'تسلم إيدك، أكلتك النهارده جاهزة.', save: 'ضيفها للمفضلة', daftarSave: 'احفظها في أكلاتي', daftarSaved: 'اتحفظت في أكلاتي', cont: 'كمّل',
    home: 'الرئيسية', timerDone: 'المؤقت خلص', pause: 'وقّف', resume: 'كمّل', start: 'ابدأ المؤقت', reset: 'من الأول',
  },
  daftar: {
    title: 'أكلاتي', hint: 'كل أكلة بتعملها بتتسجل هنا!', saved: 'اتسجلت في أكلاتي!', stamp: 'اتعملت', week: 'أكلة الأسبوع', fresh: 'جديدة!',
    like: 'عجبني', dislike: 'معجبنيش', back: 'رجوع', empty: 'لسه فاضي… يلا نطبخ حاجة!',
  },
  fageny: {
    title: 'فاجئني', bubble1: 'سندس مخبية مفاجأة تحت الغطاء!', open: 'افتح المفاجأة', bubbleLibrary: 'طلعت لك أكلة من المكتبة!',
    bubbleFantasy: 'سندس اخترعتها بنفسها!', badgeLibrary: 'من المكتبة', badgeFantasy: 'من خيال سندس',
    cook: 'يلا نطبخها', replay: 'مرة تانية',
  },
  fridge: {
    title: 'التلاجة', introBubble: 'أهلاً! اختار وجبتك الأول', mealTitle: 'النهارده نطبخ إيه؟',
    openBubble: 'قلّب في التلاجة!', kitchenAsk: 'إيه اللي عندك في المطبخ؟', scrollHint: 'في مكونات تحت ⬇', countSuffix: 'مختارين', pickedCount: (n: number) => (n === 0 ? 'اختار مكوناتك' : n === 1 ? 'مكون واحد' : n === 2 ? 'مكونين' : n <= 10 ? `${n} مكونات` : `${n} مكون`), catTitle: 'التصنيفات', catAll: 'الكل', catProtein: 'بروتين', catVeg: 'خضار', catCarbs: 'نشويات', catDairy: 'ألبان وجبن', catExtras: 'إضافات', // main 2026-12-05: Arabic-Indic digits here too, like the world chips (٣ مكونات), same 1 / 2 / 3-10 / 11+ forms
    catCount: (n: number) => (n === 1 ? 'مكون واحد' : n === 2 ? 'مكونين' : n <= 10 ? `${arNum(n)} مكونات` : `${arNum(n)} مكون`),
    picked: 'اختيار حلو!', next: 'كمّل ⬅', sheetTitle: 'آخر حاجة ونبدأ',
    servingsQ: 'هتطبخ لكام فرد؟', servingsUnit: 'أفراد', fewer: 'قلّل', more: 'زوّد',
    prefQ: 'عندك تفضيل؟', prefAny: 'أي حاجة', prefBudget: 'اقتصادية', go: 'يلا نشوف هنعمل إيه', barGo: 'كمّل',
  },
  stove: {
    title: 'البوتاجاز', context: (meal: string, n: number) => `${meal} · ${n === 1 ? 'فرد واحد' : n === 2 ? 'فردين' : n <= 10 ? `${arNum(n)} أفراد` : `${arNum(n)} فرد`}`, back: '↩ التلاجة',
    bubblePick: 'اختار حلتك!', bubbleOne: 'دوس على الكارت وابدأ!', inventedBy: 'من اختراع سندس', okAll: 'كل مكوناتك موجودة', missOne: 'ناقصك مكون واحد',
    summary: (steps: number, full: boolean | null) => { const ar = arNum(steps); return full === null ? `${ar} خطوات` : `${ar} خطوات · ${full ? 'كل مكوناتك موجودة' : 'ناقصك مكون واحد'}`; },
    showSteps: 'شوف الخطوات', cook: 'يلا نطبخها',
    step: (i: number, m: number) => `الخطوة ${i} من ${m}`, prev: 'اللي قبلها', next: 'الخطوة اللي بعدها ⬅',
    finish: 'خلّصنا، بالهنا والشفا',
  },
  rating: {
    title: `إيه رأيك في ${APP_NAME}؟`, sub: 'تقييمك بياخد ثانية، وبيساعدنا نعمل التطبيق أحسن',
    highTitle: 'يا سلام!', highThanks: 'تقييمك وصل، شكرًا. مبسوطين إن التجربة كانت حلوة', ok: 'تمام',
    lowTitle: 'في حاجة مش مظبوطة؟', lowSub: 'قولنا إيه اللي حصل عشان نصلحها', placeholder: 'اكتب اللي حصل هنا…',
    dishTitle: (d: string) => `إيه رأيك في ${d}؟`, dishSub: 'قيّم الأكلة بالنجوم، بياخد ثانية', dishLowSub: 'إيه اللي كان مش مظبوط في الأكلة دي؟',
    send: 'ابعت الملاحظة', later: 'مش دلوقتي', skip: 'بعدين',
    sentTitle: 'ملاحظتك وصلت', sentText: 'شكرًا، وصلت ملاحظتك. هنبص عليها ونصلحها',
    sendError: 'حصلت مشكلة، جرّب تبعت تاني بعد شوية', starsLabel: 'قيّم بالنجوم', star: (n: number) => `${n} من 3 نجوم`,
  },
  favorites: { title: 'المفضلة', empty: 'لسه مفيش حاجة في المفضلة', emptyText: 'دوس على القلب في أي أكلة تعجبك وهتلاقيها هنا.', emptyAction: 'شوف اقتراحات', removed: 'اتشالت من المفضلة' },
  history: {
    title: 'آخر وصفات', today: 'النهارده', yesterday: 'امبارح', older: 'أقدم', empty: 'لسه مفيش وصفات سابقة', emptyText: 'أول أكلة تجهزها هتظهر هنا.',
    clearAll: 'امسح السجل', clearTitle: 'تمسح كل السجل؟', clearText: 'الوصفات المحفوظة في المفضلة مش هتتأثر.', deleted: 'اتمسحت من السجل',
  },
  scene: { greetMorning: 'صباح الفل!', greetAfternoon: 'عصاريّة حلوة!', greetEvening: 'مساء الفل!', greetNight: 'بالهنا!' },
  settings: {
    title: 'الإعدادات', pantry: 'أساسيات المطبخ', pantryHint: 'حاجات بنفترض إنها موجودة عندك دايمًا.', editStaples: 'عدّل الأساسيات', usual: 'مكوناتي المعتادة', usualHint: 'بنضيفها بضغطة واحدة وقت اختيار المكونات.',
    suggest: 'اقتراح للتطبيق', suggestHint: 'عندك فكرة أو حاجة تتحسّن؟ اكتبها هنا', suggestPlaceholder: 'اكتب اقتراحك…', suggestSend: 'ابعت الاقتراح', suggestDone: 'وصل اقتراحك، شكرًا من القلب', suggestFail: 'مقدرناش نبعت. جرّب تاني.',
    addHint: 'ضيف حاجة',
    about: `عن ${APP_NAME}`, install: 'ثبّت التطبيق', installText: 'من قايمة المتصفح اختار «إضافة إلى الشاشة الرئيسية» وهتفتحه زي أي تطبيق.',
    version: 'الإصدار', dev: 'حالات الشاشات (للتجربة)', devHint: 'غيّر حالة أي شاشة عشان تشوف التحميل والفاضي والخطأ.',
    devStates: { normal: 'عادي', loading: 'تحميل', empty: 'فاضي', error: 'خطأ' },
    devScreens: { ingredients: 'المكونات', results: 'الاقتراحات', detail: 'الوصفة', favorites: 'المفضلة', history: 'السجل' },
        aboutBody: `${APP_NAME} بتساعدك تطبخ من اللي عندك في البيت.`, aboutBodyDemo: `${APP_NAME} بتساعدك تطبخ من اللي عندك في البيت. ده عرض تجريبي.`, credits: 'حقوق الصور', rights: 'الحقوق', creditSource: 'صفحة الصورة', creditsText: 'الصور من ويكيميديا كومنز وفليكر وراو بيكسل، برخص مفتوحة. كل صورة معاها اسم صاحبها ورخصتها. الصور اللي اتقصّت أو اتغيّر حجمها متعلّم عليها بكلمة معدّلة.', creditModified: 'معدّلة (قص وتغيير حجم)', creditsError: 'قايمة الحقوق مش متاحة دلوقتي. جرّب تاني بعد شوية.',
  },
  states: { emptyTitle: 'لسه مفيش حاجة هنا', errorTitle: 'حصلت مشكلة', errorText: 'جرّب تاني بعد شوية.' },
  toast: { challenge: 'محتاجين نتأكد إنك مش روبوت. دوس حاول تاني', genFailed: 'مقدرناش نجيب اقتراحات. جرّب تاني', swapFailed: 'مقدرناش نبدّل الأكلة. جرّب تاني', quotaDone: 'خلّصت اقتراحات النهارده', burst: 'استنى دقيقة وجرّب تاني', favAdded: 'اتحفظت في المفضلة', favRemoved: 'اتشالت من المفضلة' },
} as const;
/** The count of a dish on screen: «قطعة» when the dish is sold by the piece, «فرد» otherwise (item 9). */
export const servingsFor = (r: { pieces?: number } | null | undefined, n: number): string => (r?.pieces ? pieceLabel(n) : S.results.servings(n));
