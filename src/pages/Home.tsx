import { Link } from 'react-router-dom';
import { t } from '@/lib/strings';
export default function Home() {
  return (
    <section className="flex flex-col gap-4 py-8">
      <h1 className="text-4xl font-bold leading-tight text-primary">{t.home.headline}</h1>
      <p className="max-w-md text-lg text-text-soft">{t.home.sub}</p>
      <Link to="/ingredients" className="mt-2 inline-flex min-h-11 w-fit items-center rounded-md bg-primary px-6 py-3 font-semibold text-on-primary hover:bg-primary-hover">{t.home.cta}</Link>
    </section>
  );
}
