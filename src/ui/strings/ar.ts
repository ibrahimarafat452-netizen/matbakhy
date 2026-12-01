// All user-facing text lives here. Egyptian Arabic, short and warm.
import { appConfig } from '@/app/config';
export const APP_NAME: string = appConfig.name;
export const S = {
  app: { name: APP_NAME, tagline: 'النهارده هتاكل إيه؟', demo: 'عرض تجريبي', credit: 'تم الإنشاء بواسطة المهندس إبراهيم عرفات' },
  nav: { home: 'الرئيسية', favorites: 'المفضلة', history: 'آخر وصفات', settings: 'الإعدادات', back: 'رجوع' },
  common: {
    ok: 'تمام', fewer: 'قلّل عدد الأفراد', more: 'زوّد عدد الأفراد', cancel: 'إلغاء', delete: 'مسح', clearAll: 'مسح الكل', undo: 'تراجع', close: 'قفل', retry: 'جرّب تاني', edit: 'تعديل',
    minutes: 'دقيقة', persons: 'أشخاص', person: 'شخص', share: 'شاركها', shareCopied: 'اتنسخ اللينك', yes: 'أيوه', no: 'لأ',
    loadingImg: 'الصورة مش راضية تفتح',
  },
  home: {
    headline: 'النهارده هتاكل إيه؟', sub: 'قولنا عندك إيه في المطبخ، وإحنا نطلعلك أكلة حلوة.', cta: 'يلا نختار المكونات',
    meal: 'الوجبة', have: 'عندك إيه؟', haveEmpty: 'لسه مفيش حاجة.. يلا نبدأ', addIngredients: 'ضيف مكونات',
    count: (n: number) => (n === 1 ? 'مكوّن واحد' : n === 2 ? 'مكوّنين' : n <= 10 ? `${n} مكونات` : `${n} مكوّن`),
    forHowMany: 'هنطبخ لكام واحد؟', prefs: 'تفضيلات', optional: 'اختياري',
    suggest: 'اقترحلي أكلات', needIngredients: 'اختار مكوّن واحد على الأقل الأول', quotaLeft: (n: number, of: number) => `متبقي لك النهارده ${n} من ${of}`, footerCredit: 'تم الإنشاء بواسطة المهندس إبراهيم عرفات',
    plate: (i: number) => `طبق ${i}`,
  },
  meals: { breakfast: 'فطار', lunch: 'غدا', dinner: 'عشا', snack: 'سناك', any: 'أي وقت' },
  prefs: { light: 'أخف', quick: 'خلال 30 دقيقة', easy: 'سهل' },
  ingredients: {
    title: 'اختار المكونات', search: 'دوّر على مكوّن', usual: 'مكوناتي المعتادة', restore: 'رجّع آخر اختيار',
    restored: 'رجّعنالك آخر اختيار', usualAdded: 'ضفنا مكوناتك المعتادة', usualEmpty: 'لسه مفيش مكونات معتادة. حدّدها من الإعدادات.',
    noLast: 'مفيش اختيار قديم نرجّعه', add: 'أضف مكوّن', addPlaceholder: 'اكتب اسم المكوّن', addBtn: 'ضيف',
    dup: 'المكوّن ده موجود عندك أصلًا', basket: (n: number) => (n === 1 ? 'مكوّن واحد' : n === 2 ? 'مكوّنين' : n <= 10 ? `${n} مكونات` : `${n} مكوّن`), basketOpen: 'افتح السلة', basketEmpty: 'السلة فاضية',
    remove: (n: string) => `شيل ${n}`, noResults: 'مفيش مكوّن بالاسم ده', noResultsHint: 'تقدر تضيفه بنفسك من تحت.', added: (n: string) => `ضفنا ${n}`,
    categories: { vegetables: 'خضار', protein: 'بروتين', carbs: 'نشويات', dairy: 'ألبان', extras: 'إضافات' },
  },
  loading: { cancel: 'إلغاء', msgs: ['بنفتش في مكوناتك...', 'بنظبط المقادير...', 'بنختارلك أحلى أفكار...'] },
  results: {
    title: 'اقتراحات النهارده', another: 'اقترح غيرهم', changeIngredients: 'غيّر المكونات', changeServings: 'غيّر عدد الأشخاص',
    swap: 'بدّلها', matchFull: 'بالمكونات اللي عندك', matchPartial: 'تحتاج إضافة بسيطة', fullWhy: 'كل المكونات الأساسية موجودة عندك.',
    partialWhy: (x: string) => `محتاج بس: ${x}.`, servings: (n: number) => `${n} ${n <= 10 ? 'أفراد' : 'فرد'}`, mins: (n: number) => `${n} دقيقة`,
    difficulty: { easy: 'سهلة', medium: 'متوسطة', hard: 'محتاجة تركيز' }, save: 'ضيفها للمفضلة', saved: 'اتحفظت في المفضلة',
    servingsSheet: 'هنطبخ لكام واحد؟',
  },
  errors: {
    generic: { title: 'حصلت مشكلة صغيرة', text: 'مش قادرين نجيب الاقتراحات دلوقتي.', action: 'جرّب تاني' },
    offline: { title: 'مفيش اتصال بالنت', text: 'اتأكد من النت وجرّب تاني.', action: 'جرّب تاني' },
    noRecipes: { title: 'مفيش أكلة طلعت', text: 'المكونات دي لوحدها مش كفاية. ضيف مكوّن أو اتنين.', action: 'غيّر المكونات' },
    quota: { title: 'خلّصت اقتراحات النهارده', text: 'هتتجدد بعد منتصف الليل بتوقيت القاهرة. وفي الوقت ده وصفاتك المحفوظة معاك.', action: 'افتح المفضلة' },
    rateGlobal: { title: 'الخدمة زحمة النهارده', text: 'الاقتراحات اليومية للكل خلصت. جرّب تاني بكرة، ووصفاتك المحفوظة معاك.', action: 'افتح المفضلة' },
    rateIp: { title: 'الشبكة دي خلّصت اقتراحاتها النهارده', text: 'الحد اليومي للشبكة اللي انت عليها خلص (مش لموبايلك انت). جرّب شبكة تانية أو استنى لبعد منتصف الليل بتوقيت القاهرة.', action: 'افتح المفضلة' },
    rateBurst: { title: 'استنى لحظة', text: 'طلبات كتير ورا بعض. استنى دقيقة وجرّب تاني.', action: 'جرّب تاني' },
    notFound: { title: 'الوصفة مش موجودة', text: 'يمكن اتمسحت أو اللينك غلط.', action: 'ارجع للرئيسية' },
  },
  detail: {
    servings: 'عدد الأشخاص', servingsNote: 'الكميات المكتوبة للعدد الأساسي', ingredients: 'المكونات', have: 'عندك', pantry: 'من أساسيات المطبخ',
    optional: 'اختياري', ready: (a: number, b: number) => `جهزت ${a} من ${b}`, steps: 'الخطوات', start: 'ابدأ الطبخ', timer: 'ابدأ التايمر',
    timerPause: 'وقّف', timerReset: 'من الأول', tips: 'نصيحة', optionalBadge: 'اختياري',
  },
  cook: {
    next: 'التالي', prev: 'السابق', exit: 'خروج', exitTitle: 'تخرج من الطبخ؟', exitText: 'هترجع للوصفة وتكمل وقت ما تحب.', stay: 'كمّل طبخ',
    leave: 'اخرج', step: (a: number, b: number) => `خطوة ${a} من ${b}`, done: 'بالهنا والشفا', doneText: 'تسلم إيدك على أكلتك النهارده.', save: 'ضيفها للمفضلة',
    home: 'الرئيسية', timerDone: 'التايمر خلص', pause: 'وقّف', resume: 'كمّل', reset: 'من الأول',
  },
  favorites: { title: 'المفضلة', empty: 'لسه ما حفظتش حاجة', emptyText: 'دوس على القلب في أي وصفة وهتلاقيها هنا.', emptyAction: 'شوف اقتراحات', removed: 'اتشالت من المفضلة' },
  history: {
    title: 'آخر وصفات', today: 'النهارده', yesterday: 'امبارح', older: 'أقدم', empty: 'لسه مفيش وصفات قديمة', emptyText: 'الوصفات اللي هتفتحها هتتسجل هنا.',
    clearAll: 'امسح السجل', clearTitle: 'تمسح كل السجل؟', clearText: 'الوصفات المحفوظة في المفضلة مش هتتأثر.', deleted: 'اتمسحت من السجل',
  },
  settings: {
    title: 'الإعدادات', pantry: 'أساسيات المطبخ', pantryHint: 'حاجات بنفترض إنها موجودة عندك دايمًا.', usual: 'مكوناتي المعتادة', usualHint: 'بنضيفها بضغطة واحدة وقت اختيار المكونات.',
    addHint: 'ضيف حاجة', clear: 'امسح بيانات التطبيق', clearTitle: 'تمسح كل بياناتك؟', clearText: 'هيتمسح المفضلة والسجل والاختيارات. ده مش بيرجع.', cleared: 'اتمسح كل حاجة',
    about: `عن ${APP_NAME}`, install: 'ثبّت التطبيق', installText: 'من قايمة المتصفح اختار "إضافة إلى الشاشة الرئيسية" وهتفتحه زي أي تطبيق.',
    version: 'الإصدار', dev: 'حالات الشاشات (للتجربة)', devHint: 'غيّر حالة أي شاشة عشان تشوف التحميل والفاضي والخطأ.',
    devStates: { normal: 'عادي', loading: 'تحميل', empty: 'فاضي', error: 'خطأ' },
    devScreens: { ingredients: 'المكونات', results: 'الاقتراحات', detail: 'الوصفة', favorites: 'المفضلة', history: 'السجل' },
        aboutBody: `${APP_NAME} بتساعدك تطبخ من اللي عندك في البيت.`, aboutBodyDemo: `${APP_NAME} بتساعدك تطبخ من اللي عندك في البيت. ده عرض تجريبي.`, credits: 'حقوق الصور', rights: 'الحقوق', creditSource: 'صفحة الصورة', creditsText: 'الصور من ويكيميديا كومنز وفليكر وrawpixel، برخص مفتوحة. كل صورة معاها اسم صاحبها ورخصتها. الصور اللي اتقصّت أو اتغيّر حجمها متعلّم عليها بكلمة معدّلة.', creditModified: 'معدّلة (قص وتغيير حجم)', creditsError: 'قايمة الحقوق مش متاحة دلوقتي. جرّب تاني بعد شوية.',
  },
  states: { emptyTitle: 'فاضي هنا', errorTitle: 'حصلت مشكلة', errorText: 'جرّب تاني بعد شوية.' },
  toast: { genFailed: 'مقدرناش نجيب اقتراحات. جرّب تاني', swapFailed: 'مقدرناش نبدّل الأكلة. جرّب تاني', quotaDone: 'خلّصت اقتراحات النهارده', favAdded: 'اتحفظت في المفضلة', favRemoved: 'اتشالت من المفضلة' },
} as const;
