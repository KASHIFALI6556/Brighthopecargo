import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { createManifestAction } from '../actions';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function Manifests({ params, searchParams }: { params: { locale: Locale }; searchParams: { err?: string; ok?: string } }) {
  const L = params.locale; const agent = await requireAgent(L, 'agent.manifest'); const t = await getT(L); const sb = createClient();
  const { data: list } = await sb.from('manifests').select('id,manifest_number,status,created_at,dispatched_at,transport_mode,transport_reference,origin:hubs!manifests_origin_hub_id_fkey(name),manifest_boxes(count)').order('created_at', { ascending: false }).limit(60);
  const sel = 'h-10 w-full rounded-lg border border-navy-100 bg-white px-3 text-sm';
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('a.agp.nav.manifests')}</h1>
      {searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}{searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}
      <form action={createManifestAction} className="grid gap-3 rounded-xl border border-navy-100 bg-white p-4 md:grid-cols-5">
        <input type="hidden" name="locale" value={L} />
        {agent.hubs.length > 1 ? <Select name="hub_id" label={t('a.agp.hub')}>{agent.hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select> : <input type="hidden" name="hub_id" value={agent.hubs[0]?.id ?? ''} />}
        <div className="space-y-1.5"><label className="block text-sm font-medium text-navy-800">{t('a.agp.mode')}</label><select name="transport_mode" className={sel}><option value="">—</option>{['air', 'sea', 'land'].map((m) => <option key={m} value={m}>{t(`a.agp.tm.${m}`)}</option>)}</select></div>
        <Input name="transport_reference" label={t('a.agp.transportRef')} maxLength={80} dir="ltr" /><Input name="notes" label={t('a.agp.notes')} maxLength={300} />
        <div className="flex items-end"><Button type="submit">{t('a.agp.newManifest')}</Button></div>
      </form>
      {(list?.length ?? 0) === 0 ? <Alert variant="info">{t('a.agp.none')}</Alert> : (
        <TableWrap><Table><THead><tr>{['manifest', 'hub', 'status', 'boxes', 'date', 'actions'].map((k) => <TH key={k}>{t(`a.agp.col.${k}`)}</TH>)}</tr></THead>
          <tbody>{list?.map((m) => { const o = Array.isArray(m.origin) ? m.origin[0] : m.origin; const n = (m.manifest_boxes as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
            return <TR key={m.id}><TD dir="ltr" className="font-semibold"><Link className="text-royal-700 hover:underline" href={`/${L}/agent/manifests/${m.id}`}>{m.manifest_number}</Link></TD><TD>{o?.name}</TD><TD>{t(`a.agp.mstatus.${m.status}`)}</TD><TD dir="ltr">{n}</TD><TD className="whitespace-nowrap">{formatDateTime(m.dispatched_at ?? m.created_at, L)}</TD>
              <TD><Link className="text-xs font-medium text-royal-700 hover:underline" href={`/${L}/agent/manifests/${m.id}`}>{t('a.view')}</Link></TD></TR>; })}</tbody></Table></TableWrap>)}
    </div>
  );
}
