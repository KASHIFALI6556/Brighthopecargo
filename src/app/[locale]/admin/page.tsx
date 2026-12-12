import Link from 'next/link';
import { Boxes, CheckCircle2, ClipboardList, Coins, Package, Truck, Users, UserCog, Wallet, XCircle, AlertCircle, CalendarDays, Percent, TrendingUp } from 'lucide-react';
import { Card, CardBody, CardHeader, CardTitle, StatCard } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { AgentChart, CollectionChart, DailyBookingsChart, DestinationChart, MonthlyRevenueChart } from '@/components/admin/charts';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
type Dash = {
  kpis: Record<string, number>;
  daily_bookings: { date: string; count: number }[]; monthly_revenue: { month: string; revenue: number }[];
  by_destination: { name: string; count: number }[]; agent_performance: { name: string; bookings: number; revenue: number }[];
  payment_collection: { date: string; amount: number }[];
  recent_bookings: { id: string; booking_number: string; created_at: string; total: number; amount_paid: number; status: string; payment_status: string; sender: string }[];
  recent_payments: { id: string; payment_number: string; paid_at: string; amount: number; kind: string; method: string; booking_number: string | null }[];
  pending_approvals: { id: string; request_number: string; created_at: string; sender: string; box_count: number | null; total_weight_kg: number | null }[];
  notifications: { id: string; type: string; title: string; body: string | null; is_read: boolean; created_at: string }[];
};

export default async function AdminDashboard({ params, searchParams }: { params: { locale: Locale }; searchParams: { denied?: string } }) {
  const profile = await requireOffice(params.locale);
  const t = await getT(params.locale);
  const { data, error } = await createClient().rpc('admin_dashboard', { p_days: 14 });
  const d = data as Dash | null;
  const k = d?.kpis ?? {};
  const L = params.locale;
  const tiles: [string, React.ReactNode, React.ReactNode][] = [
    ['a.kpi.todayBookings', k.today_bookings, <CalendarDays key="1" className="h-5 w-5" />],
    ['a.kpi.totalBookings', k.total_bookings, <Package key="2" className="h-5 w-5" />],
    ['a.kpi.pendingRequests', k.pending_requests, <ClipboardList key="3" className="h-5 w-5" />],
    ['a.kpi.confirmed', k.confirmed, <CheckCircle2 key="4" className="h-5 w-5" />],
    ['a.kpi.inTransit', k.in_transit, <Truck key="5" className="h-5 w-5" />],
    ['a.kpi.delivered', k.delivered, <CheckCircle2 key="6" className="h-5 w-5" />],
    ['a.kpi.cancelled', k.cancelled, <XCircle key="7" className="h-5 w-5" />],
    ['a.kpi.todayRevenue', money(k.today_revenue), <Coins key="8" className="h-5 w-5" />],
    ['a.kpi.monthlyRevenue', money(k.monthly_revenue), <TrendingUp key="9" className="h-5 w-5" />],
    ['a.kpi.totalRevenue', money(k.total_revenue), <Wallet key="10" className="h-5 w-5" />],
    ['a.kpi.paid', money(k.paid_amount), <CheckCircle2 key="11" className="h-5 w-5" />],
    ['a.kpi.unpaid', money(k.unpaid_amount), <AlertCircle key="12" className="h-5 w-5" />],
    ['a.kpi.partial', k.partial_payments, <Percent key="13" className="h-5 w-5" />],
    ['a.kpi.customers', k.total_customers, <Users key="14" className="h-5 w-5" />],
    ['a.kpi.agents', k.total_agents, <UserCog key="15" className="h-5 w-5" />],
    ['a.kpi.active', k.active_shipments, <Boxes key="16" className="h-5 w-5" />],
  ];
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold">{t('admin.welcome', { name: profile.fullName ?? profile.username ?? '' })}</h1><p className="text-sm text-navy-700/70">{t('a.dash.subtitle')}</p></div>
      {searchParams.denied && <Alert variant="error">{t('a.err.forbidden')}</Alert>}
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="kpis">
        {tiles.map(([label, v, icon]) => <StatCard key={label} label={t(label)} value={<span data-kpi={label}>{v ?? 0}</span>} icon={icon} />)}
      </div>
      {d && (<>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>{t('a.chart.daily')}</CardTitle></CardHeader><CardBody><DailyBookingsChart data={d.daily_bookings} /></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.chart.monthly')}</CardTitle></CardHeader><CardBody><MonthlyRevenueChart data={d.monthly_revenue} /></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.chart.destination')}</CardTitle></CardHeader><CardBody><DestinationChart data={d.by_destination} /></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.chart.agents')}</CardTitle></CardHeader><CardBody><AgentChart data={d.agent_performance} /></CardBody></Card>
          <Card className="lg:col-span-2"><CardHeader><CardTitle>{t('a.chart.collection')}</CardTitle></CardHeader><CardBody><CollectionChart data={d.payment_collection} /></CardBody></Card>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>{t('a.recent.bookings')}</CardTitle></CardHeader><CardBody className="p-0"><ul className="divide-y divide-navy-100 text-sm">
            {d.recent_bookings.length === 0 && <li className="p-4 text-navy-700/60">—</li>}
            {d.recent_bookings.map((b) => <li key={b.id} className="flex items-center justify-between gap-3 px-5 py-3"><span><span className="font-semibold" dir="ltr">{b.booking_number}</span><span className="block text-xs text-navy-700/70">{b.sender} · {formatDateTime(b.created_at, L)}</span></span><span className="text-end" dir="ltr">{money(b.total)}<span className="block text-xs text-navy-700/70">{b.payment_status}</span></span></li>)}</ul></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.recent.payments')}</CardTitle></CardHeader><CardBody className="p-0"><ul className="divide-y divide-navy-100 text-sm">
            {d.recent_payments.length === 0 && <li className="p-4 text-navy-700/60">—</li>}
            {d.recent_payments.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3"><span><span className="font-semibold" dir="ltr">{p.payment_number}</span><span className="block text-xs text-navy-700/70">{p.booking_number ?? '—'} · {p.method}{p.paid_at ? ` · ${formatDateTime(p.paid_at, L)}` : ''}</span></span><span className={p.kind === 'refund' ? 'text-red-700' : 'text-emerald-700'} dir="ltr">{p.kind === 'refund' ? '−' : '+'}{money(p.amount)}</span></li>)}</ul></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.recent.approvals')}</CardTitle></CardHeader><CardBody className="p-0"><ul className="divide-y divide-navy-100 text-sm">
            {d.pending_approvals.length === 0 && <li className="p-4 text-navy-700/60">{t('admin.requests.empty')}</li>}
            {d.pending_approvals.map((r) => <li key={r.id}><Link href={`/${L}/admin/requests/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-sky-50"><span><span className="font-semibold" dir="ltr">{r.request_number}</span><span className="block text-xs text-navy-700/70">{r.sender} · {formatDateTime(r.created_at, L)}</span></span><span className="text-xs text-navy-700" dir="ltr">{r.box_count ?? '—'} box · {r.total_weight_kg ?? '—'} kg</span></Link></li>)}</ul></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.recent.notifications')}</CardTitle></CardHeader><CardBody className="p-0"><ul className="divide-y divide-navy-100 text-sm">
            {d.notifications.length === 0 && <li className="p-4 text-navy-700/60">{t('a.notif.none')}</li>}
            {d.notifications.map((n) => <li key={n.id} className="px-5 py-3"><span className={n.is_read ? '' : 'font-semibold'}>{n.title}</span><span className="block text-xs text-navy-700/70">{formatDateTime(n.created_at, L)}</span></li>)}</ul></CardBody></Card>
        </div>
      </>)}
    </div>
  );
}
