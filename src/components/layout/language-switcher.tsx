'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Languages } from 'lucide-react';
import { locales, localeNames, type Locale } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import { cn } from '@/lib/utils';

export function LanguageSwitcher({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const rest = pathname.split('/').slice(2).join('/');
  const hrefFor = (l: Locale) => `/${l}${rest ? `/${rest}` : ''}${search ? `?${search}` : ''}`;
  return (
    <div className="flex items-center gap-1" aria-label={t('common.language')}>
      <Languages className={cn('h-4 w-4', tone === 'light' ? 'text-sky-200' : 'text-navy-700')} aria-hidden />
      {locales.map((l) => (
        <Link key={l} href={hrefFor(l)} hrefLang={l} lang={l} aria-current={l === locale ? 'true' : undefined}
          className={cn('rounded-md px-2 py-1 text-xs font-medium transition',
            l === locale ? 'bg-royal-600 text-white' : tone === 'light' ? 'text-sky-100 hover:bg-white/10' : 'text-navy-800 hover:bg-navy-50')}>
          {localeNames[l]}
        </Link>
      ))}
    </div>
  );
}
