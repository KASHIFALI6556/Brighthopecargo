import { Suspense } from 'react';
import { Sidebar, type NavItem } from './sidebar';
import { Logo } from './logo';
import { LanguageSwitcher } from './language-switcher';
import { SignOutButton } from './sign-out-button';
import type { SessionProfile } from '@/types';
import type { Locale } from '@/lib/i18n/config';
import { getT } from '@/lib/i18n/get-dictionary';

export async function DashboardLayout({ locale, profile, nav, children }: { locale: Locale; profile: SessionProfile; nav: NavItem[]; children: React.ReactNode }) {
  const t = await getT(locale);
  return (
    <div className="flex min-h-screen bg-sky-50/50">
      <aside className="hidden w-64 shrink-0 flex-col bg-navy-900 p-4 md:flex">
        <Logo tone="light" className="mb-8 px-2" />
        <Sidebar items={nav} locale={locale} comingSoon={t('common.comingSoon')} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-navy-100 bg-white px-4">
          <div className="md:hidden"><Logo /></div>
          <div className="ms-auto flex items-center gap-4">
            <Suspense fallback={null}><LanguageSwitcher /></Suspense>
            <div className="hidden text-end text-sm sm:block">
              <p className="font-medium text-navy-900">{profile.fullName ?? profile.username}</p>
              <p className="text-xs text-navy-700/70">{t(`roles.${profile.role}`)}</p>
            </div>
            <SignOutButton locale={locale} label={t('nav.signOut')} />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
