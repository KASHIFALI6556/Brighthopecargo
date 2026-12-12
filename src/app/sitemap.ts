import type { MetadataRoute } from 'next';
import { locales } from '@/lib/i18n/config';
import { siteUrl } from '@/lib/seo';

const paths = ['', '/home', '/track', '/book', '/items', '/shop', '/how-it-works', '/services', '/destinations', '/payment', '/about', '/contact'];
export default function sitemap(): MetadataRoute.Sitemap {
  return locales.flatMap((l) => paths.map((p) => ({
    url: `${siteUrl()}/${l}${p}`, lastModified: new Date(), changeFrequency: p === '' || p === '/home' ? 'weekly' as const : 'monthly' as const, priority: p === '/home' ? 1 : 0.7,
    alternates: { languages: Object.fromEntries(locales.map((x) => [x, `${siteUrl()}/${x}${p}`])) },
  })));
}
