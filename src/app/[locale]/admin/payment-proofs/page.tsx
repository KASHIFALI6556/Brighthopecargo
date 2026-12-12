import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { Alert } from '@/components/ui/alert';
import { ProofActions } from '@/components/admin/proof-actions';
import { createClient } from '@/lib/supabase/server';
import { requireOffice } from '@/lib/auth/session';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const badge: Record<string, string> = { pending: 'bg-amber-100 text-amber-800', approved: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800' };

export default async function ProofsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { view?: string } }) {
  const profile = await requireOffice(params.locale, 'payments.verify', 'payments.view');
  const canVerify = profile.permissions.includes('payments.verify') && profile.permissions.includes('payments.record');
  const t = await getT(params.locale);
  const supabase = createClient();
  let q = supabase.from('payment_proof_submissions')
    .select('id,submission_number,created_at,booking_ref,booking_id,customer_name,amount,currency,transaction_reference,storage_path,notes,status,review_note,booking:bookings(booking_number)')
    .order('created_at', { ascending: false }).limit(200);
  if (searchParams.view !== 'all') q = q.eq('status', 'pending');
  const { data, error } = await q;
  // Private bucket: short-lived signed links (5 min), generated only for signed-in office staff.
  const rows = await Promise.all((data ?? []).map(async (r) => ({ ...r, url: (await supabase.storage.from('payment-proofs').createSignedUrl(r.storage_path, 300)).data?.signedUrl ?? null })));
  const bn = (v: unknown) => (Array.isArray(v) ? v[0] : v) as { booking_number: string } | null;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">{t('admin.proofs.title')}</h1>
        <div className="flex gap-2 text-sm">{[['pending', 'admin.requests.pending'], ['all', 'admin.requests.all']].map(([k, l]) => <a key={k} href={`?view=${k}`} className={cn('rounded-lg px-3 py-1.5 font-medium', (searchParams.view === 'all') === (k === 'all') ? 'bg-royal-600 text-white' : 'bg-white ring-1 ring-navy-100')}>{t(l)}</a>)}</div></div>
      <Alert variant="info">{t('a.pf.notice')}</Alert>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && rows.length === 0 ? <Alert variant="info">{t('admin.proofs.empty')}</Alert> : (
        <TableWrap><Table>
          <THead><tr><TH>{t('admin.proofs.number')}</TH><TH>{t('admin.requests.date')}</TH><TH>{t('admin.proofs.booking')}</TH><TH>{t('admin.proofs.customer')}</TH><TH>{t('admin.proofs.amount')}</TH><TH>{t('admin.proofs.txn')}</TH><TH>{t('admin.requests.status')}</TH><TH>{t('admin.proofs.file')}</TH>{canVerify && <TH>{t('a.actions')}</TH>}</tr></THead>
          <tbody>{rows.map((r) => (
            <TR key={r.id}>
              <TD dir="ltr" className="font-semibold">{r.submission_number}</TD><TD>{formatDateTime(r.created_at, params.locale)}</TD>
              <TD dir="ltr">{r.booking_ref}<br /><span className={r.booking_id ? 'text-xs text-emerald-700' : 'text-xs text-amber-700'}>{r.booking_id ? `${t('admin.proofs.matched')}: ${bn(r.booking)?.booking_number ?? ''}` : t('admin.proofs.unmatched')}</span></TD>
              <TD>{r.customer_name}{r.notes ? <p className="max-w-xs text-xs text-navy-700/70">{r.notes}</p> : null}{r.review_note ? <p className="max-w-xs text-xs italic">{r.review_note}</p> : null}</TD>
              <TD dir="ltr">{r.amount} {r.currency}</TD><TD dir="ltr">{r.transaction_reference ?? '—'}</TD>
              <TD><span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', badge[r.status])}>{r.status === 'pending' ? t('admin.proofs.pendingVerification') : t(`a.pf.${r.status}`)}</span></TD>
              <TD>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium text-royal-700 hover:underline">{t('admin.proofs.view')}</a> : '—'}</TD>
              {canVerify && <TD>{r.status === 'pending' ? <ProofActions id={r.id} amount={Number(r.amount)} suggestedSno={bn(r.booking)?.booking_number ?? (/^BK-/i.test(r.booking_ref) ? r.booking_ref : '')} /> : '—'}</TD>}
            </TR>))}</tbody>
        </Table></TableWrap>
      )}
    </div>
  );
}
