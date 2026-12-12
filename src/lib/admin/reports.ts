import type { SupabaseClient } from '@supabase/supabase-js';

export type Kind = 'text' | 'money' | 'num' | 'date';
export interface Col { key: string; kind: Kind; sum?: boolean }
export interface ReportDef { slug: string; perm: string; cols: Col[]; usesCountry?: boolean; usesDates?: boolean }
export interface Filters { from: string; to: string; country?: string }
export interface ReportResult { cols: Col[]; rows: Record<string, string | number | null>[]; totals?: Record<string, number> }
type Row = Record<string, any>; // eslint-disable-line

const m = (key: string, sum = true): Col => ({ key, kind: 'money', sum });
const nn = (key: string, sum = true): Col => ({ key, kind: 'num', sum });
const tx = (key: string): Col => ({ key, kind: 'text' });
const dt = (key: string): Col => ({ key, kind: 'date' });
const GROUP_COLS = [nn('bookings'), nn('boxes'), nn('weight_kg'), m('total'), m('paid'), m('balance')];

export const REPORTS: ReportDef[] = [
  { slug: 'daily-bookings', perm: 'reports.view', usesCountry: true, usesDates: true, cols: [tx('sno'), dt('booking_date'), tx('sender'), tx('receiver'), tx('country'), nn('boxes'), nn('weight_kg'), m('total'), m('paid'), m('balance'), tx('status')] },
  { slug: 'monthly-bookings', perm: 'reports.view', usesCountry: true, usesDates: true, cols: [tx('month'), ...GROUP_COLS] },
  { slug: 'country-wise', perm: 'reports.view', usesDates: true, cols: [tx('country'), ...GROUP_COLS] },
  { slug: 'hub-wise', perm: 'reports.view', usesCountry: true, usesDates: true, cols: [tx('hub'), ...GROUP_COLS] },
  { slug: 'agent-performance', perm: 'reports.view', usesCountry: true, usesDates: true, cols: [tx('agent'), nn('bookings'), nn('delivered'), nn('weight_kg'), m('total'), m('paid'), m('balance')] },
  { slug: 'customer-outstanding', perm: 'reports.view', usesCountry: true, usesDates: true, cols: [tx('sender'), tx('sender_phone'), nn('bookings'), m('total'), m('paid'), m('balance')] },
  { slug: 'collections', perm: 'reports.view', usesCountry: true, usesDates: true, cols: [tx('payment_number'), dt('pay_date'), tx('kind'), tx('method'), tx('customer'), tx('sno'), m('signed_amount'), tx('received_by')] },
  { slug: 'pending-payments', perm: 'reports.view', usesCountry: true, usesDates: true, cols: [tx('sno'), dt('booking_date'), tx('sender'), tx('sender_phone'), tx('country'), m('total'), m('paid'), m('balance'), tx('payment_status')] },
  { slug: 'product-sales', perm: 'reports.view', usesDates: true, cols: [tx('order_number'), dt('order_date'), tx('customer'), tx('product_name'), nn('quantity'), m('unit_price', false), m('line_total')] },
  { slug: 'product-profit', perm: 'reports.view', usesDates: true, cols: [tx('product_name'), nn('quantity'), m('revenue'), m('cost'), m('margin')] },
  { slug: 'expenses', perm: 'expenses.view', usesDates: true, cols: [dt('expense_date'), tx('category'), tx('description'), tx('method'), m('amount')] },
  { slug: 'profit-loss', perm: 'expenses.view', usesDates: true, cols: [tx('item'), m('value', false)] },
  { slug: 'customers-list', perm: 'customers.view', cols: [tx('customer_code'), tx('sender'), tx('sender_phone'), tx('email'), tx('address'), dt('created_date')] },
  { slug: 'products-list', perm: 'products.view', cols: [tx('sku'), tx('product_name'), tx('category'), m('price', false), m('sale_price', false), nn('stock'), tx('active')] },
  { slug: 'shipments-list', perm: 'shipments.view', usesDates: true, cols: [tx('tracking_number'), tx('sno'), nn('box_number', false), nn('weight_kg'), tx('receiver'), tx('country'), tx('status'), dt('created_date')] },
  { slug: 'agents-list', perm: 'agents.manage', cols: [tx('agent_code'), tx('agent'), tx('username'), tx('email'), tx('country'), tx('active')] },
];
export const reportBySlug = (s: string) => REPORTS.find((r) => r.slug === s);

const PAGE = 1000, MAX_PAGES = 200;   // 200k rows ceiling; the paging loop stops as soon as a page comes back short
/** PostgREST returns at most 1000 rows per request, so page through. */
async function all(make: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const { data, error } = await make(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}
const n3 = (x: unknown) => Math.round(Number(x ?? 0) * 1000) / 1000;
function group(rows: Row[], keyOf: (r: Row) => string, init: (r: Row) => Row, add: (acc: Row, r: Row) => void): Row[] {
  const g = new Map<string, Row>();
  for (const r of rows) { const k = keyOf(r); let a = g.get(k); if (!a) { a = init(r); g.set(k, a); } add(a, r); }
  return Array.from(g.values());
}
const bookingAgg = (a: Row, r: Row) => { a.bookings = (a.bookings ?? 0) + 1; a.boxes = (a.boxes ?? 0) + Number(r.boxes); a.weight_kg = n3((a.weight_kg ?? 0) + Number(r.weight_kg)); a.total = n3((a.total ?? 0) + Number(r.total)); a.paid = n3((a.paid ?? 0) + Number(r.paid)); a.balance = n3((a.balance ?? 0) + Number(r.balance)); };

export async function runReport(sb: SupabaseClient, slug: string, f: Filters): Promise<ReportResult> {
  const def = reportBySlug(slug); if (!def) throw new Error('unknown_report');
  const bookings = () => all((a, b) => { let q = sb.from('v_report_bookings').select('*').gte('booking_date', f.from).lte('booking_date', f.to).order('booking_date').range(a, b); if (f.country) q = q.eq('country_code', f.country); return q; });
  const live = async () => (await bookings()).filter((r) => r.status !== 'cancelled');
  let rows: Row[] = [];
  switch (slug) {
    case 'daily-bookings': rows = await bookings(); break;
    case 'monthly-bookings': rows = group(await live(), (r) => String(r.booking_date).slice(0, 7), (r) => ({ month: String(r.booking_date).slice(0, 7) }), bookingAgg).sort((a, b) => a.month.localeCompare(b.month)); break;
    case 'country-wise': rows = group(await live(), (r) => r.country, (r) => ({ country: r.country }), bookingAgg).sort((a, b) => b.total - a.total); break;
    case 'hub-wise': rows = group(await live(), (r) => r.hub, (r) => ({ hub: r.hub }), bookingAgg).sort((a, b) => b.total - a.total); break;
    case 'agent-performance': rows = group(await bookings().then((x) => x.filter((r) => r.status !== 'cancelled')), (r) => r.agent ?? '—', (r) => ({ agent: r.agent ?? '—', delivered: 0 }),
      (a, r) => { bookingAgg(a, r); if (r.status === 'delivered') a.delivered += 1; }).sort((a, b) => b.total - a.total); break;
    case 'customer-outstanding': rows = group((await live()).filter((r) => Number(r.balance) > 0.0005), (r) => `${r.customer_id}`, (r) => ({ sender: r.sender, sender_phone: r.sender_phone }), bookingAgg).sort((a, b) => b.balance - a.balance); break;
    case 'pending-payments': rows = (await live()).filter((r) => r.payment_status === 'unpaid' || r.payment_status === 'partially_paid'); break;
    case 'collections': rows = await all((a, b) => { let q = sb.from('v_report_payments').select('*').gte('pay_date', f.from).lte('pay_date', f.to).order('paid_at').range(a, b); if (f.country) q = q.eq('country_code', f.country); return q; }); break;
    case 'product-sales': rows = (await all((a, b) => sb.from('v_report_order_items').select('*').gte('order_date', f.from).lte('order_date', f.to).order('created_at').range(a, b))).filter((r) => r.order_status !== 'cancelled' && r.order_status !== 'refunded'); break;
    case 'product-profit': rows = group((await all((a, b) => sb.from('v_report_order_items').select('*').gte('order_date', f.from).lte('order_date', f.to).order('created_at').range(a, b))).filter((r) => r.order_status !== 'cancelled' && r.order_status !== 'refunded'),
      (r) => r.product_name, (r) => ({ product_name: r.product_name }), (a, r) => { a.quantity = (a.quantity ?? 0) + Number(r.quantity); a.revenue = n3((a.revenue ?? 0) + Number(r.line_total)); a.cost = n3((a.cost ?? 0) + Number(r.cost_total)); a.margin = n3((a.margin ?? 0) + Number(r.margin)); }).sort((a, b) => b.margin - a.margin); break;
    case 'expenses': rows = (await all((a, b) => sb.from('expenses').select('expense_date,description,method,amount,category:expense_categories(name_en)').gte('expense_date', f.from).lte('expense_date', f.to).order('expense_date').range(a, b)))
      .map((r) => ({ ...r, category: (Array.isArray(r.category) ? r.category[0] : r.category)?.name_en ?? '' })); break;
    case 'customers-list': rows = (await all((a, b) => sb.from('customers').select('customer_code,full_name,phone,email,address,created_at').order('created_at').range(a, b)))
      .map((r) => ({ customer_code: r.customer_code, sender: r.full_name, sender_phone: r.phone, email: r.email, address: r.address, created_date: String(r.created_at).slice(0, 10) })); break;
    case 'products-list': rows = (await all((a, b) => sb.from('products').select('sku,name_en,price,sale_price,stock_quantity,is_active,category:product_categories(name_en)').order('name_en').range(a, b)))
      .map((r) => ({ sku: r.sku, product_name: r.name_en, category: (Array.isArray(r.category) ? r.category[0] : r.category)?.name_en ?? '', price: r.price, sale_price: r.sale_price ?? 0, stock: r.stock_quantity, active: r.is_active ? 'Yes' : 'No' })); break;
    case 'shipments-list': rows = (await all((a, b) => sb.from('shipment_boxes').select('tracking_number,box_number,weight_kg,status,created_at,booking:bookings(booking_number,receiver_name,destination:destinations(name_en))').gte('created_at', `${f.from}T00:00:00+03:00`).lte('created_at', `${f.to}T23:59:59+03:00`).order('created_at').range(a, b)))
      .map((r) => { const bk = Array.isArray(r.booking) ? r.booking[0] : r.booking; const d = Array.isArray(bk?.destination) ? bk.destination[0] : bk?.destination;
        return { tracking_number: r.tracking_number, sno: bk?.booking_number ?? '', box_number: r.box_number, weight_kg: r.weight_kg ?? 0, receiver: bk?.receiver_name ?? '', country: d?.name_en ?? '', status: r.status, created_date: String(r.created_at).slice(0, 10) }; }); break;
    case 'agents-list': rows = (await all((a, b) => sb.from('agents').select('agent_code,profiles:profile_id(full_name,username,email,is_active),destination:destinations(name_en)').order('agent_code').range(a, b)))
      .map((r) => { const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles; const d = Array.isArray(r.destination) ? r.destination[0] : r.destination;
        return { agent_code: r.agent_code, agent: p?.full_name ?? '', username: p?.username ?? '', email: p?.email ?? '', country: d?.name_en ?? '', active: p?.is_active ? 'Yes' : 'No' }; }); break;
    case 'profit-loss': {
      const { data, error } = await sb.rpc('profit_loss', { p_from: f.from, p_to: f.to }); if (error) throw new Error(error.message);
      const p = data as Row; rows = ['cargo_revenue', 'cargo_collected', 'product_revenue', 'product_cost', 'product_margin', 'product_collected', 'expenses', 'estimated_profit', 'collected_profit'].map((k) => ({ item: k, value: Number(p[k]) }));
      break;
    }
  }
  const totals: Record<string, number> = {};
  for (const c of def.cols) if (c.sum) totals[c.key] = n3(rows.reduce((s, r) => s + Number(r[c.key] ?? 0), 0));
  return { cols: def.cols, rows, totals: Object.keys(totals).length ? totals : undefined };
}
