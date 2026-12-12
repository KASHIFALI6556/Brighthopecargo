import Link from 'next/link';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { Alert } from '@/components/ui/alert';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { one } from '@/lib/admin/util';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const badge: Record<string, string> = { new: 'bg-amber-100 text-amber-800', contacted: 'bg-sky-100 text-navy-800', converted: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800', spam: 'bg-navy-100 text-navy-700' };

export default async function RequestsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { view?: string } }) {
  const profile = await requireOffice(params.locale, 'requests.view');
  const canAct = profile.permissions.includes('requests.approve');
  const t = await getT(params.locale);
  const L = params.locale;
  const all = searchParams.view === 'all';
  let q = createClient().from('booking_requests')
    .select('id,request_number,source,created_at,sender_name,sender_phone,receiver_name,box_count,total_weight_kg,status,destination:destinations(name_en),items:booking_request_items(name,quantity,item_type)')
    .order('created_at', { ascending: false }).limit(200);
  if (!all) q = q.in('status', ['new', 'contacted']);
  const { data, error } = await q;
  const link = 'font-medium text-royal-700 hover:underline';
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('admin.requests.title')}</h1>
        <div className="flex gap-2 text-sm">
          {[['pending', false], ['all', true]].map(([k, v]) => <Link key={String(k)} href={`?view=${k}`} className={cn('rounded-lg px-3 py-1.5 font-medium', all === v ? 'bg-royal-600 text-white' : 'bg-white text-navy-800 ring-1 ring-navy-100')}>{t(`admin.requests.${k}`)}</Link>)}
        </div>
      </div>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && (data?.length ?? 0) === 0 ? <Alert variant="info">{t('admin.requests.empty')}</Alert> : (
        <TableWrap><Table>
          <THead><tr><TH>{t('admin.requests.reference')}</TH><TH>{t('admin.requests.date')}</TH><TH>{t('admin.requests.sender')}</TH><TH>{t('a.req.mobile')}</TH><TH>{t('a.req.receiver')}</TH><TH>{t('admin.requests.destination')}</TH><TH>{t('admin.requests.boxes')}</TH><TH>{t('admin.requests.weight')}</TH><TH>{t('a.req.items')}</TH><TH>{t('admin.requests.status')}</TH><TH>{t('a.actions')}</TH></tr></THead>
          <tbody>{data?.map((r) => {
            const items = ((r.items ?? []) as { name: string; quantity: number; item_type: string }[]).filter((i) => i.item_type === 'cargo' || i.item_type === 'custom');
            const open = r.status === 'new' || r.status === 'contacted';
            return (
              <TR key={r.id}>
                <TD dir="ltr"><Link href={`/${L}/admin/requests/${r.id}`} className="font-semibold text-royal-700 hover:underline">{r.request_number}</Link>{r.source === 'agent' && <span className="ms-2 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-800">{t('a.agp.agentSubmitted')}</span>}</TD>
                <TD>{formatDateTime(r.created_at, L)}</TD>
                <TD>{r.sender_name}</TD><TD dir="ltr">{r.sender_phone}</TD><TD>{r.receiver_name}</TD>
                <TD>{one(r.destination)?.name_en ?? '—'}</TD>
                <TD dir="ltr">{r.box_count ?? '—'}</TD><TD dir="ltr">{r.total_weight_kg ?? '—'}</TD>
                <TD className="max-w-[14rem] text-xs" title={items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}>{items.slice(0, 3).map((i) => `${i.name} ×${i.quantity}`).join(', ')}{items.length > 3 ? ` +${items.length - 3}` : ''}</TD>
                <TD><span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', badge[r.status])}>{t(`admin.status.${r.status}`)}</span></TD>
                <TD><div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <Link className={link} href={`/${L}/admin/requests/${r.id}`}>{t('a.view')}</Link>
                  {canAct && open && <><Link className={link} href={`/${L}/admin/requests/${r.id}/edit`}>{t('a.edit')}</Link>
                    <Link className={link} href={`/${L}/admin/requests/${r.id}/convert`}>{t('a.req.approve')}</Link>
                    <Link className="font-medium text-red-700 hover:underline" href={`/${L}/admin/requests/${r.id}#reject`}>{t('a.req.reject')}</Link></>}
                </div></TD>
              </TR>);
          })}</tbody>
        </Table></TableWrap>
      )}
    </div>
  );
}
