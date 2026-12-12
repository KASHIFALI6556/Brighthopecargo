import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { ActivityChart, CollectedChart, CountBars, type Day } from '@/components/agent/charts';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
type K = Record<string, number | Day[]>;

export default async function AgentDashboard({ params, searchParams }: { params: { locale: Locale }; searchParams: { denied?: string } }) {
  const L = params.locale; const agent = await requireAgent(L); const t = await getT(L); const sb = createClient();
  // Everything below is read through RLS: an agent can only ever be counted/shown their own hubs' data.
  const [{ data: dash, error }, { data: recent }, { data: notes }, { data: todo }] = await Promise.all([
    sb.rpc('agent_dashboard', { p_days: 14 }),
    sb.from('v_booking_list').select('id,sno,tracking_number,sender,receiver,city_text,city,status,shipment_status,payment_status,created_at').order('created_at', { ascending: false }).limit(8),
    sb.from('notifications').select('id,title,body,created_at,is_read').order('created_at', { ascending: false }).limit(5),
    sb.from('v_booking_list').select('id,sno,receiver,status,payment_status,balance').in('status', ['confirmed', 'collected', 'out_for_delivery', 'on_hold']).order('created_at').limit(8),
  ]);
  const k = (dash ?? {}) as K; const n = (key: string) => Number(k[key] ?? 0);
  const daily = ((k.daily as Day[] | undefined) ?? []);
  const cards: [string, string | number, string?][] = [
    ['todayBookings', n('today_bookings')], ['assigned', n('assigned_total')], ['pending', n('pending')], ['received', n('received')],
    ['inTransit', n('in_transit')], ['arrived', n('arrived')], ['ofd', n('out_for_delivery')], ['delivered', n('delivered')],
    ['boxes', n('boxes')], ['weight', Number(n('weight_kg')).toFixed(1)], ['todayPayments', money(n('today_payments'))], ['unpaid', n('unpaid')],
  ];
  const stage = [['pending', 'pending'], ['received', 'received'], ['inTransit', 'in_transit'], ['arrived', 'arrived'], ['ofd', 'out_for_delivery'], ['delivered', 'delivered']].map(([lab, key]) => ({ d: t(`a.agp.kpi.${lab}`), v: n(key) }));
  const link = 'font-medium text-royal-700 hover:underline';
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold">{t('agent.welcome', { name: agent.fullName ?? agent.username ?? '' })}</h1>
        <p className="text-sm text-navy-700/70">{agent.hubs.length ? agent.hubs.map((h) => h.name).join(' · ') : t('agent.noHubs')}</p></div>
      {searchParams.denied && <Alert variant="error">{t('a.agp.denied')}</Alert>}
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6" data-testid="agent-kpis">
        {cards.map(([key, v]) => (
          <div key={key} className="rounded-xl border border-navy-100 bg-white p-4"><p className="text-xs text-navy-700/70">{t(`a.agp.kpi.${key}`)}</p><p className="mt-1 text-2xl font-bold text-navy-900" dir="ltr">{v}</p></div>))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>{t('a.agp.chart.activity')}</CardTitle></CardHeader><CardBody><ActivityChart data={daily} labels={{ bookings: t('a.agp.chart.bookings'), delivered: t('a.agp.chart.delivered'), updates: t('a.agp.chart.updates'), collected: '' }} /></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.agp.chart.stages')}</CardTitle></CardHeader><CardBody><CountBars data={stage} name={t('a.agp.chart.shipments')} /></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.agp.chart.bookingPerf')}</CardTitle></CardHeader><CardBody><CountBars data={daily.map((d) => ({ d: d.day.slice(5), v: d.bookings }))} name={t('a.agp.chart.bookings')} /></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.agp.chart.collection')}</CardTitle></CardHeader><CardBody><CollectedChart data={daily} label={t('a.agp.chart.collected')} /></CardBody></Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardHeader><CardTitle>{t('a.agp.recent')}</CardTitle></CardHeader><CardBody>
          {recent?.length ? <ul className="divide-y divide-navy-100 text-sm">{recent.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><Link className={link} href={`/${L}/agent/shipments/${b.id}`} dir="ltr">{b.sno}</Link> · {b.sender} → {b.receiver}</span>
              <span className="text-xs text-navy-700/70">{b.shipment_status ? t(`a.box.${b.shipment_status}`) : t(`a.state.${b.status}`)}</span></li>))}</ul> : <p className="text-sm text-navy-700/70">{t('a.agp.none')}</p>}
        </CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.agp.notifications')}</CardTitle></CardHeader><CardBody>
          {notes?.length ? <ul className="space-y-2 text-sm">{notes.map((x) => <li key={x.id}><p className={x.is_read ? '' : 'font-semibold'}>{x.title}</p><p className="text-xs text-navy-700/60">{formatDateTime(x.created_at, L)}</p></li>)}</ul> : <p className="text-sm text-navy-700/70">{t('a.agp.none')}</p>}
          <Link className={`${link} mt-3 inline-block text-sm`} href={`/${L}/agent/notifications`}>{t('a.agp.viewAll')}</Link>
        </CardBody></Card>
      </div>
      <Card><CardHeader><CardTitle>{t('a.agp.tasks')}</CardTitle></CardHeader><CardBody>
        <div className="mb-3 flex flex-wrap gap-4 text-sm">
          <Link className={link} href={`/${L}/agent/field-booking`}>{t('a.agp.tasksRequests', { n: n('my_requests_pending') })}</Link>
          <Link className={link} href={`/${L}/agent/payments`}>{t('a.agp.tasksCollections', { n: n('my_pending_collections') })}</Link>
          <Link className={link} href={`/${L}/agent/messages`}>{t('a.agp.tasksMessages', { n: n('unread_messages') })}</Link>
        </div>
        {todo?.length ? <ul className="divide-y divide-navy-100 text-sm">{todo.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><Link className={link} href={`/${L}/agent/shipments/${b.id}`} dir="ltr">{b.sno}</Link><span>{b.receiver}</span>
            <span className="text-xs text-navy-700/70">{t(`a.state.${b.status}`)}</span></li>))}</ul> : <p className="text-sm text-navy-700/70">{t('a.agp.noTasks')}</p>}
      </CardBody></Card>
    </div>
  );
}
