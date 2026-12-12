import { Suspense } from 'react';
import { AgentSidebar } from '@/components/agent/agent-sidebar';
import { IdleSignOut } from '@/components/agent/idle-signout';
import { NotificationBell } from '@/components/admin/notification-bell';
import { Logo } from '@/components/layout/logo';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { LiveRefresh } from '@/components/admin/live-refresh';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function AgentLayout({ children, params }: { children: React.ReactNode; params: { locale: Locale } }) {
  const agent = await requireAgent(params.locale);
  const t = await getT(params.locale);
  const sb = createClient();
  const [{ count: unread }, { count: msgs }] = await Promise.all([
    sb.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false),
    sb.from('agent_messages').select('id', { count: 'exact', head: true }).eq('from_office', true).is('read_at', null),
  ]);
  const idle = Number(process.env.NEXT_PUBLIC_AGENT_IDLE_MINUTES ?? 30);
  return (
    <div className="flex min-h-screen bg-sky-50/50">
      <aside className="hidden w-64 shrink-0 flex-col bg-navy-900 p-4 md:flex print:hidden">
        <Logo tone="light" className="mb-2 px-2" size="sm" />
        <p className="mb-4 px-3 text-xs text-sky-200/80">{agent.hubs.map((h) => h.name).join(' · ') || t('a.agp.noHubs')}</p>
        <AgentSidebar perms={agent.perms} unreadMessages={msgs ?? 0} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-navy-100 bg-white px-4 print:hidden">
          <div className="md:hidden"><Logo size="sm" /></div>
          <div className="ms-auto flex items-center gap-3">
            <Suspense fallback={null}><LanguageSwitcher /></Suspense>
            <NotificationBell initialUnread={unread ?? 0} portal="agent" userId={agent.id} />
            <div className="hidden text-end text-sm sm:block">
              <p className="font-medium text-navy-900">{agent.fullName ?? agent.username}</p>
              <p className="text-xs text-navy-700/70">{t('roles.agent')}{agent.agentCode ? ` · ${agent.agentCode}` : ''}</p>
            </div>
          </div>
        </header>
        {/* phone navigation: the sidebar is hidden below md, so a compact menu is shown instead */}
        <details className="border-b border-navy-100 bg-navy-900 p-3 md:hidden print:hidden"><summary className="cursor-pointer text-sm font-medium text-white">{t('a.agp.menu')}</summary><div className="mt-3 flex flex-col"><AgentSidebar perms={agent.perms} unreadMessages={msgs ?? 0} /></div></details>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
      <LiveRefresh tables={['bookings', 'tracking_events', 'delivery_proofs', 'manifests', 'agent_messages', 'agent_collections', 'booking_requests']} />
      <IdleSignOut minutes={idle} />
    </div>
  );
}
