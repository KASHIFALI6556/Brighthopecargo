import { NextResponse, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { createClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { translate } from '@/lib/i18n/translate';
import { isLocale, defaultLocale } from '@/lib/i18n/config';
import { one, uuidOk } from '@/lib/admin/util';

export const dynamic = 'force-dynamic';

/** Manifest to Excel. Authorisation = RLS: a manifest of another hub simply isn't returned (404). Agents need agent.manifest; office staff are allowed by RLS. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  if (!uuidOk(params.id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const sb = createClient(); const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { data: can } = await sb.rpc('agent_can', { p_code: 'agent.manifest' });
  const { data: office } = await sb.rpc('has_permission', { p_code: 'shipments.view' });
  if (can !== true && office !== true) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { data: m } = await sb.from('manifests').select('id,manifest_number,status,created_at,dispatched_at,transport_mode,transport_reference,origin:hubs!manifests_origin_hub_id_fkey(name)').eq('id', params.id).maybeSingle();
  if (!m) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const { data: rows } = await sb.from('manifest_boxes').select('box:shipment_boxes!inner(box_number,tracking_number,weight_kg,status,booking:bookings!inner(booking_number,receiver_name,receiver_city,customer:customers(full_name),destination:destinations(name_en)))').eq('manifest_id', m.id);
  const lv = req.nextUrl.searchParams.get('locale') ?? ''; const dict = await getDictionary(isLocale(lv) ? lv : defaultLocale); const t = (k: string) => translate(dict, k);
  const wb = new ExcelJS.Workbook(); wb.creator = 'Bright Hope Cargo'; const ws = wb.addWorksheet(m.manifest_number.slice(0, 31));
  ws.addRow(['BRIGHT HOPE CARGO']).font = { bold: true, size: 14 };
  ws.addRow([t('a.agp.manifestTitle'), m.manifest_number, one<{ name: string }>(m.origin)?.name ?? '', (m.dispatched_at ?? m.created_at).slice(0, 10), t(`a.agp.mstatus.${m.status}`)]); ws.addRow([]);
  const head = ws.addRow(['#', t('a.agp.col.sno'), t('a.agp.col.tracking'), t('a.agp.col.sender'), t('a.agp.col.receiver'), t('a.agp.col.destination'), t('a.agp.col.boxes'), t('a.agp.col.weight'), t('a.agp.col.status')]);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } }; head.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A5B' } }; });
  let i = 0, w = 0;
  for (const r of rows ?? []) {
    const bx = one<any>(r.box); const bk = one<any>(bx?.booking); i++; w += Number(bx?.weight_kg ?? 0);
    ws.addRow([i, bk?.booking_number, bx?.tracking_number, one<any>(bk?.customer)?.full_name ?? '', bk?.receiver_name ?? '', `${one<any>(bk?.destination)?.name_en ?? ''}${bk?.receiver_city ? ` — ${bk.receiver_city}` : ''}`, bx?.box_number, Number(bx?.weight_kg ?? 0), t(`a.box.${bx?.status}`)]);
  }
  ws.addRow([]); const tot = ws.addRow(['', t('a.fin.total'), '', '', '', '', i, w]); tot.font = { bold: true };
  ws.columns.forEach((c, idx) => { c.width = [5, 16, 22, 22, 22, 26, 8, 12, 18][idx] ?? 14; });
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="manifest-${m.manifest_number}.xlsx"`, 'Cache-Control': 'no-store' } });
}
