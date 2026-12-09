/** UX pass 2 copy (Egyptian Arabic). No claim here describes something that does not exist. */
import { M } from '../stories/copy';
export const U = {
  settings: {
    sound: 'الصوت', voice: 'اقرا الخطوة بصوت عالي', voiceHint: 'بيقرا الخطوة اللي قدامك وإنت بتطبخ.', noArabicVoice: 'جهازك مفيهوش صوت عربي، يعني القراءة مش هتشتغل.',
    sfx: 'أصوات صغيرة', sfxHint: 'نغمة خفيفة لما تعدّي خطوة أو تخلّص.',
    motion: 'الحركة', reduce: 'قلّل الحركة', reduceHint: 'بيوقف الحركات المتكررة في المطبخ.',
    font: 'حجم الخط', fontM: 'عادي', fontL: 'كبير', fontXL: 'كبير جدًا',
    mine: 'مكوناتي', mineHint: 'المكونات اللي عندك دايمًا، وأي مكون ضفته بإيدك.', custom: 'اللي ضفته بإيدك', customEmpty: 'لسه مضفتش مكونات بإيدك.', remove: 'شيل',
    on: 'شغّال', off: 'مطفي',
  },
  reminder: {
    title: 'تنبيه وقت الأكل', toggle: 'نبّهني وقت الأكل', hint: 'إشعار جديد في وقت كل وجبة: فطار وغداء وعشاء.',
    mealLabel: 'الوجبة', meals: { breakfast: 'فطار', lunch: 'غداء', dinner: 'عشاء' }, timeLabel: 'الوقت',
    rounding: 'الإشعار بييجي في أقرب خمس دقايق لوقت الوجبة.',
    quiet: 'مش بنبعت إشعارات من حداشر بالليل لستة الصبح. اختار وقت تاني.',
    notsaved: 'الوقت ماتحفظش، جرّب تاني.',
    ios: 'التنبيهات المجدولة شغالة على أندرويد وكروم بس، ولازم التطبيق يكون متثبّت على الشاشة الرئيسية. على الآيفون وفايرفوكس مش مدعومة، يعني ممكن متجيش خالص. لو التنبيه مهم، سيب التطبيق مفتوح في الخلفية.',
    denied: 'الإشعارات مقفولة من إعدادات المتصفح. افتح إعدادات الموقع، شغّل التنبيهات، وجرّب تاني.',
    try: 'جرّب الإشعار', tryHint: 'بيطلعلك الإشعار حالًا عشان تشوفه بعينك.',
    unsupported: 'المتصفح ده مش بيدعم التنبيهات.',
  },
  fridge: { carriedNote: (n: number) => (n === 1 ? 'مكون واحد متختار من المرة اللي فاتت' : `${n} مكونات متختارة من المرة اللي فاتت`), clearAll: 'مسح الكل', addTitle: 'مش لاقي مكون؟', addPlaceholder: 'اكتب اسم المكون', add: 'ضيف', added: 'اتضاف',
    found: (n: string) => `لقيناه: ${n}`, limit: 'الاسم طويل شوية، اختصره', exists: 'المكون ده متضاف قبل كده', unknown: 'مش لاقيين المكون ده. اكتب اسمه تاني', didYouMean: (n: string) => `تقصد ${n}؟ اكتبها كده` },
  // the map's own name lives in one place (stories/copy): the shelf chip says exactly what the map screen says
  shelf: { title: 'رف سندس', surprise: 'فاجئني', days: 'أكلاتي', map: M.name },
  results: { more: 'كمان أكلات', swap: 'غيّرها', exhausted: 'خلصت اختياراتك', missing: 'ناقصك مكون أو اتنين', ready: 'تقدر تطبخها دلوقتي',
    // library -> AI handover (main 2026-12-04, spec from Ibrahim): the button says what the press will do BEFORE it is pressed
    libraryEmpty: 'مفيش غير دول', back: 'اللي قبلهم', thinking: 'سندس بتفكر...', looking: 'بندوّر على أكلات تانية...',
    // Ibrahim 2026-12-07 (via main): once the library is done, the arrow itself says what the press will do. Same button, same
    // place, same quiet weight - only the words change, and they say the library ran out and a new dish comes next, not an order.
    // Ibrahim via main 2026-12-08: the offer is one sentence in Sundus's voice, in the arrow's own place, shown only when the
    // library is truly done - not on any page and not before.
    sundusOffer: 'لو دول مش عاجبينك، سندس هتعمل لك حاجة',
    // the badge on the dish Sundus made: her voice, never a word about how it was made
    sundusBadge: 'سندس عملتها لك',
    // Ibrahim 2026-12-07 (via main): a failed Sundus round never hides the arrow and never leaves the screen silent
    retry: 'حاول تاني', challenge: 'محتاجين نتأكد إنك مش روبوت. دوس حاول تاني',
    // Ibrahim 2026-12-07: after two failed checks in one session the app stops asking, and says so with a way forward
    challengeBlocked: 'مش قادر أتأكد منك دلوقتي',
    challengeLater: 'جرّب تاني بعد شوية',
    searchDish: 'ابحث عن أكلة',
    quotaLine: 'اقتراحات النهارده خلصت، وبعد نص الليل بترجع من الأول.',
    busy: 'لحظة',
    // owner-approved 2026-12-05: a filter that found nothing says so in plain words instead of a vague note
    // owner 2026-12-05 (Ibrahim, via main): when two chips have dishes and the third has none, the third is named out loud -
    // the dishes below fit the chips that are still on, and the line says which ones. Never a silent drop.
    chipUnavailable: (missing: 'healthy' | 'quick' | 'economy', kept: Array<'healthy' | 'quick' | 'economy'>) => {
      const word = (k: 'healthy' | 'quick' | 'economy') => k === 'healthy' ? 'صحية' : k === 'quick' ? 'سريعة' : 'اقتصادية';
      return kept.length ? `مفيش أكلة ${word(missing)} بالمكونات دي. اللي تحت ${kept.map(word).join(' و')} بس.` : `مفيش أكلة ${word(missing)} بالمكونات دي.`;
    },
    noSpread: 'مفيش سفرة بالمكونات دي، دي أقرب حاجة',
    // the human check could not run, so the library answered: say where the dishes came from, never dress a library dish as invented
    fallback: 'التحقق مكمّلش، دي أكلات من المكتبة',
    // the dish she typed is not in the library: name it, never a cheerful «جرّب دي»
    noDish: (n: string) => `مفيش عندنا ${n}. دي أكلات من المكتبة`, aiTag: 'جديدة من سندس', allowanceGone: 'اقتراحات النهارده خلصت، وبعد نص الليل بترجع من الأول، ومستنيك بكرة بأكلات جديدة.' },
  // Ibrahim via main 2026-12-08: the filter chip carries the name of the filter that is actually running, in the
  // masculine form he gave («اقتصادي»، «سريع»، «صحي»). With no filter running the chip shows no word at all - the
  // affordance is the funnel icon alone, and «الفلتر» is only its accessible name.
  stove: { filter: 'الفلتر', filterOn: { economy: 'اقتصادي', quick: 'سريع', healthy: 'صحي' } as Record<'economy' | 'quick' | 'healthy', string>, have: 'موجود', missing: 'ناقص' },
  cook: { timerLabel: 'المؤقت', start: 'يلا نطبخ', missing: 'ناقص', prev: 'اللي قبلها', next: 'الخطوة اللي بعدها', exit: 'اخرج من الطبخ', exitAria: 'اخرج من الطبخ وارجع للاختيارات', speak: 'اسمع الخطوة', stopSpeak: 'وقّف الصوت', step: (i: number, n: number) => `الخطوة ${i} من ${n}` },
};
