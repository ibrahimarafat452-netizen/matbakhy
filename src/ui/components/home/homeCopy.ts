/** Home copy added by the redesign. Not in ar.ts (developer-owned): move these when merging. Neutral wording on purpose. */
export const HOME_COPY = {
  surprise: 'فاجئني',
  quickTitle: 'اختار اللي موجود في البيت',
  quickAll: 'اختار من كل المكونات',
  servingsNote: 'هنظبطلك المقادير والخطوات على قد العدد بالظبط',
  guides: { meal: 'اختار الوجبة اللي نفسك فيها', have: 'دوس على المكونات الموجودة عندك', serv: 'حدد العدد اللي هتطبخ ليه', prefs: 'صحي أو سريعة، لو حابب' },
  suggest: 'اقترحلي أكلة',
  quota: (n: number) => `باقي لك ${n}`,
  needOne: 'اختار مكون واحد على الأقل',
  tipLabel: 'نصيحة',
  tipText: 'اختار المكونات اللي عندك وهنظبط لك الوصفة على قدها', // neutral until image-match lands; then use the spec text
  dish: {
    label: 'اكتب اسم أكلتك',
    placeholder: 'اسم الأكلة',
    clear: 'امسح',
    close: 'اقفل',
    none: 'مفيش أكلة بالاسم ده عندنا',
    mealCount: (label: string, n: number) => `${label} · ${n} ${n >= 3 && n <= 10 ? 'أطباق' : 'طبق'}`,
    prev: 'السابق', next: 'التالي', pageOf: (i: number, n: number) => `${i} من ${n}`,
    closest: 'تقصد واحدة من دول؟',
    orElse: 'لو أكلتك مش من دول',
    swapNote: (typed: string, dish: string, lack: string[]) => `مفيش عندنا «${typed}» بالظبط. الأقرب «${dish}»، من غير ${lack.join(' و')}.`, swapGo: 'افتح الأقرب برضه',
    byIngredients: 'دوّر بالمكونات اللي عندك',
    /** main 2026-12-06 (Ibrahim, verbatim): one line under the results, and the same line is the primary answer when the
     *  search finds nothing. It opens a box for what the cook actually has in mind, and that text is what Sundus cooks from.
     *  The screen never says «AI» and never offers «سندس هتعملها لك». */
    describe: 'مش دول؟ دوس هنا',
    describeHint: 'اكتب الأكلة اللي في دماغك، أو الوصف اللي نفسك فيه',
    describeSend: 'ابعت',
    asking: 'سندس بتجهّزها...',
    quota: 'اقتراحات النهارده خلصت، وبعد نص الليل بترجع من الأول، ومستنيك بكرة بأكلات جديدة.',
    /** main 2026-12-05: a 429 under the search box, one line, no dialog: the smart suggestions are out, the library is not. */
    quotaInline: 'الاقتراحات الذكية مش متاحة دلوقتي، بس نتايج المكتبة زي ما هي.',
    /** Ibrahim 2026-12-07 (via main): the human check failing is its own fact, said plainly, with one retry button next to it.
     *  Never «سندس مقدرتش تجهّزها» and never the quota line: those say something else happened. */
    challenge: 'محتاجين نتأكد إنك مش روبوت. دوس حاول تاني',
    challengeRetry: 'حاول تاني',
    challengeWait: 'بنتأكد إنك مش روبوت...',
    // Ibrahim 2026-12-07: two failed checks in one session end the asking - no retry button, just the truth and a wait
    challengeBlocked: 'مش قادر أتأكد منك دلوقتي',
    challengeLater: 'جرّب تاني بعد شوية',
    busy: 'طلبات كتير ورا بعض. استنى دقيقة وجرّب تاني.',
    fail: 'سندس مقدرتش تجهّزها دلوقتي. جرّب تاني بعد شوية.',
    openFail: 'الأكلة دي مفتحتش دلوقتي. جرّب تاني.',
    prepared: 'جهّزتها سندس',
    fallbackLibrary: 'التحقق مكمّلش، دي نسخة المكتبة',
  },
};
