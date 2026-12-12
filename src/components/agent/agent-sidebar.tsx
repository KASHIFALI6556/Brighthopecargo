'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTransition } from 'react';
import { Bell, BarChart3, ClipboardList, FilePlus2, KeyRound, LayoutDashboard, ListChecks, LogOut, MessageSquare, Package, Route, ScrollText, Truck, UserCircle, Wallet, type LucideIcon } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { agentSignOutAction } from '@/app/[locale]/agent-login/actions';
import { cn } from '@/lib/utils';

export interface AgentNavItem { href: string; key: string; icon: string; perm?: string }
/** Order is the one in the Phase 4 brief. `perm`: only shown while the agent holds that agent.* permission. */
export const AGENT_NAV: AgentNavItem[] = [
  { href: '/agent', key: 'dashboard', icon: 'dashboard' },
  { href: '/agent/shipments', key: 'shipments', icon: 'shipments' },
  { href: '/agent/field-booking', key: 'field', icon: 'field', perm: 'agent.book' },
  { href: '/agent/bookings', key: 'assigned', icon: 'assigned' },
  { href: '/agent/tracking', key: 'tracking', icon: 'tracking' },
  { href: '/agent/manifests', key: 'manifests', icon: 'manifests', perm: 'agent.manifest' },
  { href: '/agent/deliveries', key: 'deliveries', icon: 'deliveries', perm: 'agent.deliver' },
  { href: '/agent/payments', key: 'payments', icon: 'payments', perm: 'agent.payments' },
  { href: '/agent/notifications', key: 'notifications', icon: 'notifications' },
  { href: '/agent/messages', key: 'messages', icon: 'messages' },
  { href: '/agent/reports', key: 'reports', icon: 'reports' },
  { href: '/agent/profile', key: 'profile', icon: 'profile' },
  { href: '/change-password', key: 'password', icon: 'password' },
];
const icons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, shipments: Package, field: FilePlus2, assigned: ClipboardList, tracking: Route, manifests: ScrollText, deliveries: Truck,
  payments: Wallet, notifications: Bell, messages: MessageSquare, reports: BarChart3, profile: UserCircle, password: KeyRound,
};

export function AgentSidebar({ perms, unreadMessages = 0 }: { perms: string[]; unreadMessages?: number }) {
  const pathname = usePathname(); const { t, locale } = useI18n(); const [busy, start] = useTransition();
  const base = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium';
  const items = AGENT_NAV.filter((i) => !i.perm || perms.includes(i.perm));
  return (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto" aria-label="Agent">
      {items.map((item) => {
        const Icon = icons[item.icon] ?? ListChecks; const href = `/${locale}${item.href}`;
        const active = item.href === '/agent' ? pathname === href : pathname.startsWith(href);
        return (
          <Link key={item.href} href={href} aria-current={active ? 'page' : undefined} className={cn(base, active ? 'bg-royal-600 text-white' : 'text-sky-100 hover:bg-white/10')}>
            <Icon className="h-4 w-4" />{t(`a.agp.nav.${item.key}`)}
            {item.key === 'messages' && unreadMessages ? <span className="ms-auto rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-navy-900">{unreadMessages}</span> : null}
          </Link>
        );
      })}
      <div className="mt-3 border-t border-white/10 pt-3">
        <button disabled={busy} onClick={() => start(() => agentSignOutAction(locale))} className={cn(base, 'text-sky-100 hover:bg-white/10')}><LogOut className="h-4 w-4" />{t('a.agp.nav.logout')}</button>
      </div>
    </nav>
  );
}
