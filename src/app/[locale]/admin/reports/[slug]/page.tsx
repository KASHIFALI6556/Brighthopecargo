import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { PrintBar } from '@/components/admin/print-bar';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { money } from '@/lib/admin/calc';
import { reportBySlug, runReport, type ReportResult } from '@/lib/admin/reports';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const SHOW_LIMIT = 1000;

export default async function ReportPage({ params, searchParams }: { params: { locale: Locale; slug: string }; searchParams: { from?: string; to?: string; country?: string } }) {
  const def = reportBySlug(params.slug); if (!def) notFound();
  await requireOffice(params.locale, def.perm);
  const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const from = isDate(searchParams.from) ? searchParams.from! : `${today.slice(0, 7)}-01`; const to = isDate(searchParams.to) ? searchParams.to! : today;
  const country = /^[A-Z]{2}$/.test(searchParams.country ?? '') ? searchParams.country : undefined;
  let res: ReportResult | null = null; let failed = false;
  try { res = await runReport(sb, def.slug, { from, to, country }); } catch { failed = true; }
  const { data: countries } = def.usesCountry ? await sb.from('destinations').select('code,name_en').order('sort_order') : { data: [] };
  const cell = (c: { key: string; kind: string }, r: Record<string, unknown>) => {
    const v = r[c.key];
    if (c.kind === 'money') return money(Number(v ?? 0)); if (c.kind === 'num') return Number(v ?? 0).toLocaleString('en-US', { maximumFractionDigits: 3 });
    if (def.slug === 'profit-loss' && c.key === 'item') return t(`a.rep.pl.${String(v)}`);
    if (c.key === 'status') return t(`a.state.${String(v)}`); if (c.key === 'payment_status') return t(`a.pay.${String(v)}`);
    if (c.key === 'method') return t(`a.method.${String(v)}`); if (c.key === 'kind') return t(`a.pay.${String(v)}`);
    return v === null || v === undefined || v === '' ? '—' : String(v);
  };
  const xlsx = `/api/admin/reports/${def.slug}?from=${from}&to=${to}${country ? `&country=${country}` : ''}&locale=${L}`;
  return (
    <div className="space-y-5">
      <Link href={`/${L}/admin/reports`} className="text-sm font-medium text-royal-700 hover:underline print:hidden">← {t('a.nav.reports')}</Link>
      <form method="get" className="flex flex-wrap items-end gap-2 print:hidden">
        <label className="text-sm">{t('a.bk.from')}<input type="date" name="from" defaultValue={from} className="mt-1 block h-9 rounded-lg border border-navy-100 px-2" /></label>
        <label className="text-sm">{t('a.bk.to')}<input type="date" name="to" defaultValue={to} className="mt-1 block h-9 rounded-lg border border-navy-100 px-2" /></label>
        {def.usesCountry && <select name="country" defaultValue={country ?? ''} className="h-9 rounded-lg border border-navy-100 bg-white px-2 text-sm"><option value="">{t('a.bk.allCountries')}</option>{countries?.map((c) => <option key={c.code} value={c.code}>{c.name_en}</option>)}</select>}
        <button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form>
      <div className="flex flex-wrap items-center gap-2 print:hidden"><PrintBar targetId="report-doc" fileName={`${def.slug}-${from}_${to}`} baseHref={`/${L}/admin/reports/${def.slug}`} format="a4" />
        <a href={xlsx} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white">{t('a.rep.excel')}</a></div>
      {failed && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {res && (
        <div id="report-doc" className="space-y-3 bg-white p-4">
          <div className="flex items-center justify-between border-b border-navy-100 pb-3"><div><p className="text-lg font-extrabold text-navy-900">BRIGHT HOPE CARGO</p><h1 className="text-xl font-bold">{t(`a.rep.${def.slug}`)}</h1></div><p className="text-sm" dir="ltr">{from} → {to}{country ? ` · ${country}` : ''}</p></div>
          {res.rows.length === 0 ? <Alert variant="info">{t('a.rep.none')}</Alert> : <>
            {res.rows.length > SHOW_LIMIT && <Alert variant="info">{t('a.rep.truncated', { n: SHOW_LIMIT })}</Alert>}
            <TableWrap><Table><THead><tr>{res.cols.map((c) => <TH key={c.key} className={c.kind === 'money' || c.kind === 'num' ? 'text-end' : ''}>{t(`a.rep.c.${c.key}`)}</TH>)}</tr></THead>
              <tbody>{res.rows.slice(0, SHOW_LIMIT).map((r, i) => <TR key={i}>{res.cols.map((c) => <TD key={c.key} dir={c.kind === 'text' ? undefined : 'ltr'} className={c.kind === 'money' || c.kind === 'num' ? 'text-end' : ''}>{cell(c, r)}</TD>)}</TR>)}
                {res.totals && <TR className="bg-navy-50 font-bold">{res.cols.map((c, i) => <TD key={c.key} dir="ltr" className={c.kind === 'money' || c.kind === 'num' ? 'text-end' : ''}>{i === 0 ? t('a.fin.total') : res!.totals![c.key] !== undefined ? (c.kind === 'money' ? money(res!.totals![c.key]) : res!.totals![c.key]) : ''}</TD>)}</TR>}</tbody></Table></TableWrap></>}
        </div>)}
    </div>
  );
}
