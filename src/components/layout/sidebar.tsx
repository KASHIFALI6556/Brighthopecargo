'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Boxes, ClipboardList, CreditCard, FileText, LayoutDashboard, Mail, MapPin, Package, Receipt, Settings, Users, type LucideIcon } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/i18n/config';

export interface NavItem { href: string; labelKey: string; icon: keyof typeof icons; enabled?: boolean }
const icons: Record<string, LucideIcon> = { dashboard: LayoutDashboard, bookings: Package, shipments: Boxes, customers: Users, manifests: FileText, payments: CreditCard, requests: ClipboardList, proofs: Receipt, messages: Mail, reports: BarChart3, settings: Settings, hubs: MapPin };

export function Sidebar({ items, locale, comingSoon }: { items: NavItem[]; locale: Locale; comingSoon: string }) {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {items.map((item) => {
        const Icon = icons[item.icon];
        const href = `/${locale}${item.href}`;
        const active = pathname === href;
        const base = 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium';
        if (item.enabled === false)
          return <span key={item.href} title={comingSoon} aria-disabled className={cn(base, 'cursor-not-allowed text-sky-200/40')}><Icon className="h-4 w-4" />{t(item.labelKey)}</span>;
        return (
          <Link key={item.href} href={href} aria-current={active ? 'page' : undefined}
            className={cn(base, active ? 'bg-royal-600 text-white' : 'text-sky-100 hover:bg-white/10')}>
            <Icon className="h-4 w-4" />{t(item.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
