import { NextResponse, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { createClient } from '@/lib/supabase/server';
import { reportBySlug, runReport } from '@/lib/admin/reports';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { translate } from '@/lib/i18n/translate';
import { isLocale, defaultLocale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Excel export. Authorisation: signed in, holds the report's permission (checked by the DB through has_permission) — RLS still applies to every query. */
export async function GET(req: NextRequest, { params }: { params: { slug: string } }) {
  const def = reportBySlug(params.slug); if (!def) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const sb = createClient(); const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { data: ok } = await sb.rpc('has_permission', { p_code: def.perm });
  if (ok !== true) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const sp = req.nextUrl.searchParams; const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const from = isDate(sp.get('from')) ? sp.get('from')! : `${today.slice(0, 7)}-01`; const to = isDate(sp.get('to')) ? sp.get('to')! : today;
  const country = /^[A-Z]{2}$/.test(sp.get('country') ?? '') ? sp.get('country')! : undefined;
  const lv = sp.get('locale') ?? ''; const locale = isLocale(lv) ? lv : defaultLocale; const dict = await getDictionary(locale);
  const t = (k: string) => translate(dict, k);
  let result; try { result = await runReport(sb, def.slug, { from, to, country }); } catch { return NextResponse.json({ error: 'failed' }, { status: 500 }); }
  const wb = new ExcelJS.Workbook(); wb.creator = 'Bright Hope Cargo'; const ws = wb.addWorksheet(t(`a.rep.${def.slug}`).slice(0, 31));
  ws.addRow(['BRIGHT HOPE CARGO']).font = { bold: true, size: 14 }; ws.addRow([t(`a.rep.${def.slug}`), `${from} → ${to}`]); ws.addRow([]);
  const head = ws.addRow(result.cols.map((c) => t(`a.rep.c.${c.key}`))); head.font = { bold: true, color: { argb: 'FFFFFFFF' } }; head.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A5B' } }; });
  const val = (c: { key: string; kind: string }, r: Record<string, unknown>) => {
    const v = r[c.key]; if (c.kind === 'money' || c.kind === 'num') return Number(v ?? 0);
    if (def.slug === 'profit-loss' && c.key === 'item') return t(`a.rep.pl.${String(v)}`);
    return v === null || v === undefined ? '' : String(v);
  };
  for (const r of result.rows) ws.addRow(result.cols.map((c) => val(c, r)));
  if (result.totals) { const tr = ws.addRow(result.cols.map((c, i) => (i === 0 ? t('a.fin.total') : result.totals![c.key] ?? ''))); tr.font = { bold: true }; }
  result.cols.forEach((c, i) => { const col = ws.getColumn(i + 1); col.width = c.kind === 'text' ? 24 : 14; if (c.kind === 'money') col.numFmt = '#,##0.000'; });
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${def.slug}-${from}_${to}.xlsx"`, 'Cache-Control': 'no-store' } });
}
