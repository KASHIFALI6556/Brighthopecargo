'use client';
import { useFormState } from 'react-dom';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { SubmitButton } from './submit-button';
import { useI18n } from '@/lib/i18n/provider';
import { bulkStatusAction, type SState } from '@/app/[locale]/admin/shipments/actions';

const STATES = ['booking_confirmed', 'processing', 'packed', 'dispatched', 'in_transit', 'arrived_at_hub', 'customs_clearance', 'out_for_delivery', 'delivered', 'on_hold'];
export interface Row { id: string; sno: string; tracking: string | null; receiver: string | null; destination: string; boxes: number; status: string; shipment: string | null; hub: string }

export function BulkStatus({ rows }: { rows: Row[] }) {
  const { t, locale } = useI18n();
  const [s, a] = useFormState<SState, FormData>(bulkStatusAction, {});
  return (
    <form action={a} className="space-y-4"><input type="hidden" name="locale" value={locale} />
      {s.error && <Alert variant="error">{t(`a.err.${s.error}`)}</Alert>}
      {s.updated !== undefined && <Alert variant={s.ok ? 'success' : 'error'}>{t('a.sh.updated', { n: s.updated })}{s.failed?.length ? ` — ${t('a.sh.failed', { n: s.failed.length })}: ${s.failed.map((f) => `${f.sno} (${t(`a.err.${f.error}`)})`).join(', ')}` : ''}</Alert>}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-navy-100 bg-white p-4">
        <label className="text-sm font-medium">{t('a.bk.newStatus')}<select name="state" className="mt-1 block h-10 rounded-lg border border-navy-100 px-2 text-sm" defaultValue="dispatched">{STATES.map((x) => <option key={x} value={x}>{t(`a.state.${x}`)}</option>)}</select></label>
        <label className="grow text-sm font-medium">{t('a.bk.note')}<input name="note" maxLength={300} className="mt-1 block h-10 w-full rounded-lg border border-navy-100 px-3 text-sm" /></label>
        <SubmitButton>{t('a.sh.apply')}</SubmitButton></div>
      <TableWrap><Table><THead><tr><TH className="w-10" /><TH>{t('a.conv.sno')}</TH><TH>{t('a.conv.tracking')}</TH><TH>{t('a.req.receiver')}</TH><TH>{t('a.bk.col.destination')}</TH><TH>{t('a.conv.boxes')}</TH><TH>{t('a.bk.col.shipment')}</TH><TH>{t('a.conv.hub')}</TH></tr></THead>
        <tbody>{rows.length === 0 && <TR><TD colSpan={8}>{t('a.sh.none')}</TD></TR>}
          {rows.map((r) => <TR key={r.id}><TD><input type="checkbox" name="ids" value={r.id} aria-label={r.sno} /></TD><TD dir="ltr"><Link className="font-semibold text-royal-700 hover:underline" href={`/${locale}/admin/bookings/${r.id}`}>{r.sno}</Link></TD><TD dir="ltr" className="text-xs">{r.tracking}</TD><TD>{r.receiver}</TD><TD>{r.destination}</TD><TD dir="ltr">{r.boxes}</TD>
            <TD className="text-xs">{r.status === 'on_hold' ? t('a.state.on_hold') : r.shipment ? t(`a.box.${r.shipment}`) : '—'}</TD><TD>{r.hub}</TD></TR>)}</tbody></Table></TableWrap>
    </form>
  );
}
