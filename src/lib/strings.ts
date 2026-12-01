// All user-facing strings (Egyptian Arabic). UI never hard-codes copy.
import { appConfig } from '@/app/config';
export const t = {
  appName: appConfig.name,
  tagline: appConfig.tagline,
  nav: { home: 'الرئيسية', ingredients: 'مكوناتي', favorites: 'المفضلة', history: 'آخر وصفات' },
  settings: 'الإعدادات',
  home: {
    headline: 'النهارده هتاكل إيه؟',
    sub: 'قولنا عندك إيه في المطبخ، وإحنا نطلعلك أكلة حلوة.',
    cta: 'يلا نختار المكونات',
  },
  common: { loading: 'ثانية واحدة...', retry: 'جرّب تاني', close: 'قفل', back: 'رجوع', done: 'تمام', cancel: 'إلغاء' },
  empty: { title: 'لسه مفيش حاجة هنا', hint: 'أول ما تضيف حاجة هتلاقيها هنا.' },
  error: { title: 'حصلت مشكلة', hint: 'جرّب تاني بعد شوية.' },
  notFound: { title: 'الصفحة دي مش موجودة', hint: 'ممكن تكون اتنقلت أو اللينك فيه غلطة.', cta: 'ارجع للرئيسية' },
  stepper: { inc: 'زوّد', dec: 'قلّل' },
  placeholders: {
    ingredients: 'اختيار المكونات هيتعمل في المرحلة الجاية.',
    results: 'نتيجة الأكلات هتظهر هنا بعد ما نربط الاقتراحات.',
    recipe: 'تفاصيل الوصفة.',
    cook: 'وضع الطبخ.',
    favorites: 'الوصفات اللي هتحفظها هتظهر هنا.',
    history: 'آخر وصفات طلعتلك هتظهر هنا.',
    settings: 'الإعدادات.',
  },
} as const;
