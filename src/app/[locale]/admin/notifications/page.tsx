import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { markAllReadAction } from './actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { notifBody, notifTitle } from '@/lib/notification-text';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
function linkFor(L: string, type: string, d: Record<string, unknown>): string | null {
  const id = (k: string) => (typeof d[k] === 'string' && uuidOk(d[k] as string) ? (d[k] as string) : null);
  if (type === 'agent_message' && id('agent_id')) return `/${L}/admin/agents/${id('agent_id')}#messages`; if (type === 'agent_collection') return `/${L}/admin/agent-collections`; if (id('request_id')) return `/${L}/admin/requests/${id('request_id')}`; if (id('booking_id')) return `/${L}/admin/bookings/${id('booking_id')}`;
  if (id('order_id')) return `/${L}/admin/orders/${id('order_id')}`; if (type.includes('proof')) return `/${L}/admin/payment-proofs`; if (type.includes('message')) return `/${L}/admin/messages`; return null;
}
export default async function NotificationsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { all?: string } }) {
  await requireOffice(params.locale); const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  let q = sb.from('notifications').select('id,type,title,body,data,is_read,created_at').order('created_at', { ascending: false }).limit(100);
  if (!searchParams.all) q = q.eq('is_read', false);
  const { data, error } = await q;
  return (
    <div className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.nav.notifications')}</h1>
      <div className="flex gap-2"><Link href={searchParams.all ? `/${L}/admin/notifications` : `?all=1`} className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-medium">{searchParams.all ? t('a.nt.unreadOnly') : t('a.nt.showAll')}</Link>
        <form action={markAllReadAction}><input type="hidden" name="locale" value={L} /><Button type="submit" size="sm" variant="secondary">{t('a.nt.markAll')}</Button></form></div></div>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}{(data?.length ?? 0) === 0 && !error && <Alert variant="info">{t('a.nt.none')}</Alert>}
      <ul className="divide-y divide-navy-100 rounded-xl border border-navy-100 bg-white">{data?.map((n) => { const href = linkFor(L, n.type, (n.data ?? {}) as Record<string, unknown>); const inner = (<><p className={n.is_read ? '' : 'font-bold'}>{notifTitle(t, n)}</p>{notifBody(t, n) && <p className="text-sm text-navy-700/80">{notifBody(t, n)}</p>}<p className="text-xs text-navy-700/60">{formatDateTime(n.created_at, L)}</p></>);
        return <li key={n.id} className={`p-4 ${n.is_read ? '' : 'bg-sky-50'}`}>{href ? <Link href={href} className="block hover:underline">{inner}</Link> : inner}</li>; })}</ul></div>
  );
}
