'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTransition } from 'react';
import { Bell, BarChart3, Boxes, ClipboardList, CreditCard, FileText, Globe, History, LayoutDashboard, Lock, LogOut, MapPin, Package, Receipt, Settings, ScrollText, ShieldCheck, ShoppingBag, Tags, Truck, Users, UserCog, Wallet, HandCoins, type LucideIcon } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { lockSystemAction, officeSignOutAction } from '@/app/[locale]/office/actions';
import { cn } from '@/lib/utils';
import type { AdminNavItem } from '@/lib/admin/nav';

const icons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, requests: ClipboardList, bookings: Package, customers: Users, shipments: Truck, products: ShoppingBag,
  categories: Tags, orders: Boxes, payments: CreditCard, expenses: Wallet, receipts: Receipt, agents: UserCog, hubs: MapPin, manifests: ScrollText, collections: HandCoins, staff: ShieldCheck,
  notifications: Bell, reports: BarChart3, website: Globe, settings: Settings, audit: History,
};

export function AdminSidebar({ items, pending }: { items: AdminNavItem[]; pending?: number }) {
  const pathname = usePathname();
  const { t, locale } = useI18n();
  const [busy, start] = useTransition();
  const base = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium';
  return (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto" aria-label="Main">
      {items.map((item) => {
        const Icon = icons[item.icon] ?? FileText;
        const href = `/${locale}${item.href}`;
        const active = item.href === '/admin' ? pathname === href : pathname.startsWith(href);
        if (!item.built) return <span key={item.href} aria-disabled title={t('common.comingSoon')} className={cn(base, 'cursor-not-allowed text-sky-200/35')}><Icon className="h-4 w-4" />{t(`a.nav.${item.key}`)}</span>;
        return (
          <Link key={item.href} href={href} aria-current={active ? 'page' : undefined} className={cn(base, active ? 'bg-royal-600 text-white' : 'text-sky-100 hover:bg-white/10')}>
            <Icon className="h-4 w-4" />{t(`a.nav.${item.key}`)}
            {item.key === 'requests' && pending ? <span className="ms-auto rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-navy-900">{pending}</span> : null}
          </Link>
        );
      })}
      <div className="mt-3 space-y-0.5 border-t border-white/10 pt-3">
        <button disabled={busy} onClick={() => start(() => lockSystemAction(locale))} className={cn(base, 'text-sky-100 hover:bg-white/10')}><Lock className="h-4 w-4" />{t('a.nav.lock')}</button>
        <button disabled={busy} onClick={() => start(() => officeSignOutAction(locale))} className={cn(base, 'text-sky-100 hover:bg-white/10')}><LogOut className="h-4 w-4" />{t('a.nav.logout')}</button>
      </div>
    </nav>
  );
}
