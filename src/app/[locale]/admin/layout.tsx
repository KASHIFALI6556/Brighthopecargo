import { Suspense } from 'react';
import { AdminSidebar } from '@/components/admin/admin-sidebar';
import { NotificationBell } from '@/components/admin/notification-bell';
import { LiveRefresh } from '@/components/admin/live-refresh';
import { IdleLock } from '@/components/admin/idle-lock';
import { Logo } from '@/components/layout/logo';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { ADMIN_NAV } from '@/lib/admin/nav';
import { getT } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: { locale: Locale } }) {
  const profile = await requireOffice(params.locale);          // signed in + office role + not locked
  const t = await getT(params.locale);
  const supabase = createClient();
  const [{ count: unread }, { count: pending }] = await Promise.all([
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false),
    supabase.from('booking_requests').select('id', { count: 'exact', head: true }).in('status', ['new', 'contacted']),
  ]);
  const items = ADMIN_NAV.filter((i) => !i.perms || i.perms.some((p) => profile.permissions.includes(p)));
  const idle = Number(process.env.NEXT_PUBLIC_IDLE_LOCK_MINUTES ?? 15);
  return (
    <div className="flex min-h-screen bg-sky-50/50">
      <aside className="hidden w-64 shrink-0 flex-col bg-navy-900 p-4 md:flex print:hidden">
        <Logo tone="light" className="mb-6 px-2" size="sm" />
        <AdminSidebar items={items} pending={pending ?? 0} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-navy-100 bg-white px-4 print:hidden">
          <div className="md:hidden"><Logo size="sm" /></div>
          <div className="ms-auto flex items-center gap-3">
            <Suspense fallback={null}><LanguageSwitcher /></Suspense>
            <NotificationBell initialUnread={unread ?? 0} userId={profile.id} />
            <div className="hidden text-end text-sm sm:block">
              <p className="font-medium text-navy-900">{profile.fullName ?? profile.username}</p>
              <p className="text-xs text-navy-700/70">{t(`roles.${profile.role}`)}</p>
            </div>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
      <LiveRefresh tables={['booking_requests', 'bookings', 'payments', 'payment_proof_submissions', 'orders', 'products', 'tracking_events', 'delivery_proofs', 'agent_collections', 'agent_messages', 'manifests']} />
      <IdleLock minutes={idle} />
    </div>
  );
}
