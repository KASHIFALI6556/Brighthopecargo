import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import '../globals.css';
import { getDir, isLocale, locales } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { I18nProvider } from '@/lib/i18n/provider';
import { ToastProvider } from '@/components/ui/toast';
import { CartProvider } from '@/lib/cart/provider';
import { company } from '@/config/company';
import { siteUrl } from '@/lib/seo';

export const generateStaticParams = () => locales.map((locale) => ({ locale }));

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: company.name, template: `%s · ${company.name}` },
  description: company.tagline,
};

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: { locale: string } }) {
  if (!isLocale(params.locale)) notFound();
  const locale = params.locale;
  const dictionary = await getDictionary(locale);
  return (
    <html lang={locale} dir={getDir(locale)}>
      <body>
        <I18nProvider locale={locale} dictionary={dictionary}>
          <ToastProvider><CartProvider>{children}</CartProvider></ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
