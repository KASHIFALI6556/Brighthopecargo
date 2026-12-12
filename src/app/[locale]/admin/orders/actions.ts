'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { callRpc } from '@/lib/admin/act';
import { uuidOk } from '@/lib/admin/util';
import { requireOffice } from '@/lib/auth/session';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
const loc = (fd: FormData): Locale => { const v = s(fd, 'locale'); return isLocale(v) ? v : defaultLocale; };

export async function createOrderAction(fd: FormData) {
  const locale = loc(fd); await requireOffice(locale, 'orders.manage');
  const base = `/${locale}/admin/orders`; const customer = s(fd, 'customer_id');
  if (!uuidOk(customer)) redirect(`${base}/new?err=customer_required`);
  const pids = fd.getAll('product_id').map(String); const qtys = fd.getAll('quantity').map(String);
  const merged = new Map<string, number>();
  pids.forEach((p, i) => { const q = Math.floor(Number(qtys[i])); if (uuidOk(p) && q > 0) merged.set(p, (merged.get(p) ?? 0) + q); });
  if (merged.size === 0) redirect(`${base}/new?err=no_items`);
  const ship = Number(s(fd, 'shipping_amount') || 0); const vat = Number(s(fd, 'vat_percent') || 0);
  if (!(ship >= 0) || !(vat >= 0 && vat <= 100)) redirect(`${base}/new?err=invalid_amount`);
  const r = await callRpc<{ order_id?: string; id?: string }>('create_order', { p: {
    customer_id: customer, shipping_amount: ship, vat_percent: vat, notes: s(fd, 'notes'), shipping_name: s(fd, 'shipping_name'), shipping_phone: s(fd, 'shipping_phone'), shipping_address: s(fd, 'shipping_address'),
    items: Array.from(merged, ([product_id, quantity]) => ({ product_id, quantity })) } });
  if (!r.ok) redirect(`${base}/new?err=${r.error}`);
  const oid = r.data?.order_id ?? r.data?.id;
  revalidatePath(base); redirect(oid ? `${base}/${oid}?ok=1` : `${base}?ok=1`);
}

export async function orderStatusAction(fd: FormData) {
  const locale = loc(fd); await requireOffice(locale, 'orders.manage');
  const id = s(fd, 'id'); const back = `/${locale}/admin/orders/${id}`; if (!uuidOk(id)) redirect(`/${locale}/admin/orders`);
  const r = await callRpc('set_order_status', { p_id: id, p_status: s(fd, 'status') });
  revalidatePath(`/${locale}/admin/orders`); redirect(`${back}?${r.ok ? 'ok=1' : `err=${r.error}`}`);
}

export async function orderPaymentAction(fd: FormData) {
  const locale = loc(fd); const refund = s(fd, 'kind') === 'refund';
  await requireOffice(locale, refund ? 'payments.refund' : 'payments.record');
  const id = s(fd, 'id'); const back = `/${locale}/admin/orders/${id}`; if (!uuidOk(id)) redirect(`/${locale}/admin/orders`);
  const amount = Number(s(fd, 'amount')); if (!(amount > 0)) redirect(`${back}?err=invalid_amount`);
  const r = await callRpc(refund ? 'record_refund' : 'record_payment', { p: { order_id: id, amount, method: s(fd, 'method') || 'cash', reference: s(fd, 'reference'), note: s(fd, 'note') } });
  revalidatePath(`/${locale}/admin/payments`); redirect(`${back}?${r.ok ? 'ok=1' : `err=${r.error}`}`);
}
