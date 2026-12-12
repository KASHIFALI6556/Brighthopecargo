import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { markNotificationsReadAction } from '../actions';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { notifBody, notifTitle } from '@/lib/notification-text';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function AgentNotifications({ params, searchParams }: { params: { locale: Locale }; searchParams: { all?: string } }) {
  const L = params.locale; await requireAgent(L); const t = await getT(L);
  let q = createClient().from('notifications').select('id,type,title,body,data,is_read,created_at').order('created_at', { ascending: false }).limit(100);
  if (!searchParams.all) q = q.eq('is_read', false);
  const { data, error } = await q;
  const hrefFor = (d: Record<string, unknown>, type: string) => { const b = typeof d.booking_id === 'string' && uuidOk(d.booking_id) ? d.booking_id : null;
    if (b) return `/${L}/agent/shipments/${b}`; if (type.includes('message')) return `/${L}/agent/messages`; if (type.includes('collection')) return `/${L}/agent/payments`; if (type === 'request_status') return `/${L}/agent/field-booking`; return null; };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.agp.nav.notifications')}</h1>
        <div className="flex gap-2"><Link href={searchParams.all ? `/${L}/agent/notifications` : '?all=1'} className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-medium">{searchParams.all ? t('a.nt.unreadOnly') : t('a.nt.showAll')}</Link>
          <form action={markNotificationsReadAction}><input type="hidden" name="locale" value={L} /><Button type="submit" size="sm" variant="secondary">{t('a.nt.markAll')}</Button></form></div></div>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}{(data?.length ?? 0) === 0 && !error && <Alert variant="info">{t('a.nt.none')}</Alert>}
      <ul className="divide-y divide-navy-100 rounded-xl border border-navy-100 bg-white">{data?.map((n) => { const href = hrefFor((n.data ?? {}) as Record<string, unknown>, n.type);
        const inner = <><p className={n.is_read ? '' : 'font-bold'}>{notifTitle(t, n)}</p>{notifBody(t, n) && <p className="text-sm text-navy-700/80">{notifBody(t, n)}</p>}<p className="text-xs text-navy-700/60">{formatDateTime(n.created_at, L)}</p></>;
        return <li key={n.id} className={`p-4 ${n.is_read ? '' : 'bg-sky-50'}`}>{href ? <Link href={href} className="block hover:underline">{inner}</Link> : inner}</li>; })}</ul>
    </div>
  );
}
