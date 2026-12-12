import { NextResponse, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { createClient } from '@/lib/supabase/server';
import { reportDef, runAgentReport } from '@/lib/agent/reports';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { translate } from '@/lib/i18n/translate';
import { isLocale, defaultLocale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Agent report -> Excel. The agent is identified from the session; every query runs under RLS, so only the agent's own hubs are exported. */
export async function GET(req: NextRequest, { params }: { params: { slug: string } }) {
  const def = reportDef(params.slug); if (!def) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const sb = createClient(); const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { data: isAgent } = await sb.rpc('is_agent');
  if (isAgent !== true) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (def.perm) { const { data: ok } = await sb.rpc('agent_can', { p_code: def.perm }); if (ok !== true) return NextResponse.json({ error: 'forbidden' }, { status: 403 }); }
  const sp = req.nextUrl.searchParams; const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const from = isDate(sp.get('from')) ? sp.get('from')! : `${today.slice(0, 7)}-01`; const to = isDate(sp.get('to')) ? sp.get('to')! : today;
  const lv = sp.get('locale') ?? ''; const dict = await getDictionary(isLocale(lv) ? lv : defaultLocale); const t = (k: string) => translate(dict, k);
  let r; try { r = await runAgentReport(sb, def.slug, { from, to }); } catch { return NextResponse.json({ error: 'failed' }, { status: 500 }); }
  const wb = new ExcelJS.Workbook(); wb.creator = 'Bright Hope Cargo'; const ws = wb.addWorksheet(t(`a.agp.rep.${def.slug}`).slice(0, 31));
  ws.addRow(['BRIGHT HOPE CARGO']).font = { bold: true, size: 14 }; ws.addRow([t(`a.agp.rep.${def.slug}`), `${from} → ${to}`]); ws.addRow([]);
  const head = ws.addRow(r.cols.map((c) => t(`a.agp.rc.${c.key}`))); head.font = { bold: true, color: { argb: 'FFFFFFFF' } }; head.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A5B' } }; });
  for (const row of r.rows) ws.addRow(r.cols.map((c) => (c.kind === 'text' ? String(row[c.key] ?? '') : Number(row[c.key] ?? 0))));
  if (r.totals) { const tr = ws.addRow(r.cols.map((c, i) => (i === 0 ? t('a.fin.total') : r.totals![c.key] ?? ''))); tr.font = { bold: true }; }
  r.cols.forEach((c, i) => { const col = ws.getColumn(i + 1); col.width = c.kind === 'text' ? 22 : 14; if (c.kind === 'money') col.numFmt = '#,##0.000'; });
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="agent-${def.slug}-${from}_${to}.xlsx"`, 'Cache-Control': 'no-store' } });
}
