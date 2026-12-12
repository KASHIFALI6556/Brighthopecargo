import { Logo } from './logo';
import { HeaderNav, type NavLink } from './header-nav';
import type { Locale } from '@/lib/i18n/config';
import { getT } from '@/lib/i18n/get-dictionary';
import { getCompanyLive } from '@/lib/data/public';
import { company } from '@/config/company';

export async function Header({ locale }: { locale: Locale }) {
  const t = await getT(locale); const live = await getCompanyLive(company);
  const links: NavLink[] = [
    { href: '/home', label: t('nav.home') }, { href: '/track', label: t('nav.track') }, { href: '/book', label: t('nav.book') },
    { href: '/shop', label: t('nav.shop') }, { href: '/how-it-works', label: t('nav.how') }, { href: '/services', label: t('nav.services') },
    { href: '/destinations', label: t('nav.destinations') }, { href: '/payment', label: t('nav.payment') },
    { href: '/about', label: t('nav.about') }, { href: '/contact', label: t('nav.contact') },
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-navy-100 bg-white/95 backdrop-blur">
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-2">
        <Logo href={`/${locale}/home`} showTagline size="sm" src={live.logoUrl} />
        <HeaderNav locale={locale} links={links} labels={{ menu: t('nav.menu'), cart: t('nav.cart'), close: t('common.close') }} />
      </div>
    </header>
  );
}
