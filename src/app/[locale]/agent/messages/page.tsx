import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { MessageForm } from '@/components/agent/panels';
import { markMessagesReadAction } from '../actions';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function AgentMessages({ params }: { params: { locale: Locale } }) {
  const L = params.locale; const agent = await requireAgent(L); const t = await getT(L);
  const { data } = await createClient().from('agent_messages').select('id,from_office,subject,body,read_at,created_at,booking:bookings(booking_number)').eq('agent_id', agent.id).order('created_at', { ascending: false }).limit(100);
  const unread = (data ?? []).filter((m) => m.from_office && !m.read_at).length;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">{t('a.agp.nav.messages')}</h1>
        {unread > 0 && <form action={markMessagesReadAction}><input type="hidden" name="locale" value={L} /><Button type="submit" size="sm" variant="secondary">{t('a.nt.markAll')}</Button></form>}</div>
      <Card><CardHeader><CardTitle>{t('a.agp.newMessage')}</CardTitle></CardHeader><CardBody><MessageForm /></CardBody></Card>
      {(data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.agp.none')}</Alert> : (
        <ul className="space-y-3">{data?.map((m) => { const bk = Array.isArray(m.booking) ? m.booking[0] : m.booking;
          return <li key={m.id} className={cn('rounded-xl border p-4 text-sm', m.from_office ? 'border-royal-200 bg-sky-50' : 'border-navy-100 bg-white', m.from_office && !m.read_at && 'ring-2 ring-royal-300')}>
            <p className="text-xs font-semibold text-royal-700">{m.from_office ? t('a.agp.fromOffice') : t('a.agp.you')} · {formatDateTime(m.created_at, L)}{bk ? ` · ${(bk as { booking_number: string }).booking_number}` : ''}</p>
            {m.subject && <p className="font-semibold">{m.subject}</p>}<p className="whitespace-pre-wrap">{m.body}</p></li>; })}</ul>)}
    </div>
  );
}
