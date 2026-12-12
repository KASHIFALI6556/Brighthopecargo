import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { likeSafe } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const PAGE = 50;
const short = (o: unknown) => { if (!o) return ''; const s = JSON.stringify(o); return s.length > 400 ? `${s.slice(0, 400)}…` : s; };
export default async function AuditPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { table?: string; action?: string; actor?: string; from?: string; to?: string; page?: string } }) {
  await requireOffice(params.locale, 'audit.view'); const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const page = Math.max(1, Number(searchParams.page) || 1); const tbl = likeSafe(searchParams.table ?? ''); const act = likeSafe(searchParams.action ?? '');
  let q = sb.from('audit_logs').select('id,actor_id,actor_role,action,table_name,record_id,old_data,new_data,created_at', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (tbl) q = q.ilike('table_name', `%${tbl}%`); if (act) q = q.ilike('action', `%${act}%`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(searchParams.from ?? '')) q = q.gte('created_at', `${searchParams.from}T00:00:00+03:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(searchParams.to ?? '')) q = q.lte('created_at', `${searchParams.to}T23:59:59+03:00`);
  const { data, count, error } = await q;
  const ids = Array.from(new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))) as string[];
  const { data: ppl } = ids.length ? await sb.from('profiles').select('id,full_name,username').in('id', ids) : { data: [] };
  const name = new Map((ppl ?? []).map((p) => [p.id, p.full_name ?? p.username]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE)); const qs = (p: number) => `?table=${tbl}&action=${act}&from=${searchParams.from ?? ''}&to=${searchParams.to ?? ''}&page=${p}`;
  const inp = 'h-9 rounded-lg border border-navy-100 px-3 text-sm';
  return (
    <div className="space-y-5"><h1 className="text-2xl font-bold">{t('a.nav.audit')} <span className="text-sm font-normal text-navy-700/70">({count ?? 0})</span></h1>
      <form method="get" className="flex flex-wrap gap-2"><input name="table" defaultValue={searchParams.table} placeholder={t('a.au.table')} className={inp} /><input name="action" defaultValue={searchParams.action} placeholder={t('a.au.action')} className={inp} />
        <input type="date" name="from" defaultValue={searchParams.from} className={inp} /><input type="date" name="to" defaultValue={searchParams.to} className={inp} /><button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <TableWrap><Table><THead><tr><TH>{t('a.au.when')}</TH><TH>{t('a.au.who')}</TH><TH>{t('a.au.action')}</TH><TH>{t('a.au.table')}</TH><TH>{t('a.au.record')}</TH><TH>{t('a.au.details')}</TH></tr></THead>
        <tbody>{(data ?? []).length === 0 && <TR><TD colSpan={6}>{t('a.au.none')}</TD></TR>}{data?.map((r) => <TR key={r.id}><TD className="whitespace-nowrap">{formatDateTime(r.created_at, L)}</TD><TD>{r.actor_id ? name.get(r.actor_id) ?? r.actor_id.slice(0, 8) : t('a.au.system')}<div className="text-xs text-navy-700/60">{r.actor_role}</div></TD><TD dir="ltr">{r.action}</TD><TD dir="ltr">{r.table_name}</TD><TD dir="ltr" className="text-xs">{r.record_id?.slice(0, 13)}</TD>
          <TD className="max-w-md"><details><summary className="cursor-pointer text-royal-700">{t('a.au.view')}</summary><pre dir="ltr" className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-navy-50 p-2 text-[11px]">{r.old_data ? `old: ${short(r.old_data)}\n` : ''}{r.new_data ? `new: ${short(r.new_data)}` : ''}</pre></details></TD></TR>)}</tbody></Table></TableWrap>
      {pages > 1 && <div className="flex items-center justify-center gap-3 text-sm">{page > 1 && <Link className="text-royal-700" href={qs(page - 1)}>← {t('a.bk.prev')}</Link>}<span>{page} / {pages}</span>{page < pages && <Link className="text-royal-700" href={qs(page + 1)}>{t('a.bk.next')} →</Link>}</div>}</div>
  );
}
