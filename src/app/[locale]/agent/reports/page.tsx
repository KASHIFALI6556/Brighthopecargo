import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { PrintBar } from '@/components/admin/print-bar';
import { requireAgent } from '@/lib/agent/session';
import { AGENT_REPORTS, reportDef, runAgentReport, type Result } from '@/lib/agent/reports';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { money } from '@/lib/admin/calc';
import { company } from '@/config/company';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function AgentReports({ params, searchParams: sp }: { params: { locale: Locale }; searchParams: { r?: string; from?: string; to?: string } }) {
  const L = params.locale; const agent = await requireAgent(L); const t = await getT(L);
  const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const from = isDate(sp.from) ? sp.from! : `${today.slice(0, 7)}-01`; const to = isDate(sp.to) ? sp.to! : today;
  const list = AGENT_REPORTS.filter((r) => !r.perm || agent.perms.includes(r.perm));
  const def = list.find((r) => r.slug === sp.r) ?? list[0]; void reportDef;
  let result: Result | null = null; let failed = false;
  try { result = await runAgentReport(createClient(), def.slug, { from, to }); } catch { failed = true; }
  const cell = (c: { key: string; kind: string }, row: Record<string, unknown>) => { const v = row[c.key];
    if (c.kind === 'money') return money(Number(v ?? 0)); if (c.kind === 'num') return String(Number(v ?? 0)); if (c.key === 'status') return t(`a.state.${v}`) ; if (c.key === 'payment') return t(`a.pay.${v}`);
    if (c.key === 'method') return t(`a.method.${v}`); return String(v ?? ''); };
  const qs = (slug: string) => `?r=${slug}&from=${from}&to=${to}`;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold print:hidden">{t('a.agp.nav.reports')}</h1>
      <div className="flex flex-wrap gap-2 print:hidden">{list.map((r) => <Link key={r.slug} href={qs(r.slug)} className={cn('rounded-lg px-3 py-2 text-sm font-medium', r.slug === def.slug ? 'bg-royal-600 text-white' : 'bg-white ring-1 ring-navy-100')}>{t(`a.agp.rep.${r.slug}`)}</Link>)}</div>
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-navy-100 bg-white p-4 print:hidden"><input type="hidden" name="r" value={def.slug} />
        <label className="text-sm">{t('a.bk.from')}<input type="date" name="from" defaultValue={from} className="mt-1 block h-9 rounded-lg border border-navy-100 px-2" /></label>
        <label className="text-sm">{def.slug === 'daily-bookings' ? t('a.agp.day') : t('a.bk.to')}<input type="date" name="to" defaultValue={to} className="mt-1 block h-9 rounded-lg border border-navy-100 px-2" /></label>
        <button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button>
        <a className="inline-flex h-9 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white" href={`/api/agent/reports/${def.slug}?from=${from}&to=${to}&locale=${L}`}>Excel</a></form>
      <div className="print:hidden"><PrintBar targetId="agent-report" fileName={`${def.slug}-${from}_${to}`} baseHref={`/${L}/agent/reports`} format="a4" /></div>
      {failed && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <div id="agent-report" className="space-y-3 rounded-xl border border-navy-100 bg-white p-5 print:border-0 print:p-0">
        <div className="border-b border-navy-100 pb-2"><p className="font-extrabold text-navy-900">{company.name}</p><p className="text-sm">{t(`a.agp.rep.${def.slug}`)} · {def.slug === 'daily-bookings' ? to : `${from} → ${to}`} · {agent.hubs.map((h) => h.name).join(', ')}</p></div>
        {result && (result.rows.length === 0 ? <p className="text-sm text-navy-700/70">{t('a.agp.none')}</p> : (
          <TableWrap className="border-0"><Table><THead><tr>{result.cols.map((c) => <TH key={c.key}>{t(`a.agp.rc.${c.key}`)}</TH>)}</tr></THead>
            <tbody>{result.rows.map((row, i) => <TR key={i}>{result.cols.map((c) => <TD key={c.key} dir={c.kind === 'text' ? undefined : 'ltr'}>{cell(c, row)}</TD>)}</TR>)}</tbody>
            {result.totals && <tfoot><tr className="font-semibold">{result.cols.map((c, i) => <td key={c.key} className="px-4 py-2" dir="ltr">{i === 0 ? t('a.fin.total') : result!.totals![c.key] === undefined ? '' : c.kind === 'money' ? money(result!.totals![c.key]) : Number(result!.totals![c.key]).toFixed(c.key === 'weight' ? 3 : 0)}</td>)}</tr></tfoot>}</Table></TableWrap>))}
      </div>
    </div>
  );
}
