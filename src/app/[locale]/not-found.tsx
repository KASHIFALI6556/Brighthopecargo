import Link from 'next/link';
import { defaultLocale } from '@/lib/i18n/config';
import { getT } from '@/lib/i18n/get-dictionary';

export default async function NotFound() {
  const t = await getT(defaultLocale);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="text-6xl font-extrabold text-royal-600">404</p>
      <h1 className="text-xl font-semibold">{t('errors.notFound')}</h1>
      <p className="text-navy-700/70">{t('errors.notFoundText')}</p>
      <Link href="/" className="mt-2 rounded-lg bg-royal-600 px-4 py-2 text-white">{t('nav.home')}</Link>
    </main>
  );
}
