import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { DeliveryForm } from '@/components/agent/panels';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { uuidOk } from '@/lib/admin/util';
import { money } from '@/lib/admin/calc';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function DeliveryPage({ params }: { params: { locale: Locale; id: string } }) {
  const L = params.locale; await requireAgent(L, 'agent.deliver'); const t = await getT(L);
  if (!uuidOk(params.id)) notFound();
  const { data: b } = await createClient().from('v_booking_list').select('id,sno,receiver,receiver_phone,country,city,city_text,status,balance,boxes').eq('id', params.id).maybeSingle();
  if (!b) notFound();
  const ready = ['arrived', 'out_for_delivery'].includes(b.status);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href={`/${L}/agent/deliveries`} className="text-sm font-medium text-royal-700 hover:underline">← {t('a.agp.nav.deliveries')}</Link>
      <h1 className="text-2xl font-bold" dir="ltr">{b.sno}</h1>
      <p className="text-sm text-navy-700/80">{b.receiver} · <span dir="ltr">{b.receiver_phone}</span> · {b.country} {b.city ?? b.city_text ?? ''} · {b.boxes} {t('a.agp.col.boxes')}</p>
      {Number(b.balance) > 0 && <Alert variant="info">{t('a.agp.balanceDue', { amount: money(b.balance) })}</Alert>}
      {b.status === 'delivered' && <Alert variant="success">{t('a.state.delivered')}</Alert>}
      {!ready && b.status !== 'delivered' && <Alert variant="error">{t('a.err.invalid_state')}</Alert>}
      {ready && <Card><CardHeader><CardTitle>{t('a.agp.proofOfDelivery')}</CardTitle></CardHeader><CardBody><DeliveryForm id={b.id} receiver={b.receiver} phone={b.receiver_phone} /></CardBody></Card>}
    </div>
  );
}
