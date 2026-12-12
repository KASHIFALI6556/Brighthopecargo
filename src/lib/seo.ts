import 'server-only';
import type { Metadata } from 'next';
import { locales, type Locale } from '@/lib/i18n/config';
import { getT } from '@/lib/i18n/get-dictionary';

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export async function pageMetadata(locale: Locale, path: string, titleKey: string, descKey = 'brand.tagline'): Promise<Metadata> {
  const t = await getT(locale);
  const title = t(titleKey), description = t(descKey);
  return {
    title: titleKey === 'home.metaTitle' ? { absolute: title } : title, description,
    alternates: { canonical: `${siteUrl()}/${locale}${path}`, languages: Object.fromEntries(locales.map((l) => [l, `${siteUrl()}/${l}${path}`])) },
    openGraph: { title, description, type: 'website', locale, images: [{ url: `${siteUrl()}/brand/logo-circle.png`, width: 512, height: 512 }] },
  };
}
