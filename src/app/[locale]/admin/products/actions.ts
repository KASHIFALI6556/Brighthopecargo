'use server';
import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';

/** Public catalogue pages are cached for 60 s; push product changes to every language immediately. */
const refreshShop = () => { for (const l of ['en', 'ar', 'ur']) { revalidatePath(`/${l}/shop`); revalidatePath(`/${l}`); } };
import { redirect } from 'next/navigation';
import { errorCode } from '@/lib/admin/act';
import { uuidOk } from '@/lib/admin/util';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const IMG: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
const n = (fd: FormData, k: string): number | null | 'bad' => { const v = s(fd, k); if (v === '') return null; const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : 'bad'; };
const slugify = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const loc = (fd: FormData): Locale => { const v = String(fd.get('locale') ?? ''); return isLocale(v) ? v : defaultLocale; };

async function uploadImages(productId: string, files: File[], hasPrimary: boolean) {
  const sb = createClient(); let order = 0; let first = !hasPrimary;
  for (const f of files) {
    if (!f || f.size === 0) continue;
    const ext = IMG[f.type]; if (!ext || f.size > 5 * 1024 * 1024) return 'bad_file';
    const path = `${productId}/${randomUUID()}.${ext}`;
    const up = await sb.storage.from('product-images').upload(path, f, { contentType: f.type });
    if (up.error) return 'upload_failed';
    const { error } = await sb.from('product_images').insert({ product_id: productId, storage_path: path, sort_order: order++, is_primary: first });
    if (error) { await sb.storage.from('product-images').remove([path]); return errorCode(error.message); }
    first = false;
  }
  return null;
}

export async function saveProductAction(fd: FormData) {
  const locale = loc(fd); await requireOffice(locale, 'products.manage');
  const id = s(fd, 'id'); const isNew = !uuidOk(id); const base = `/${locale}/admin/products`;
  const back = isNew ? `${base}/new` : `${base}/${id}`;
  const sku = s(fd, 'sku').toUpperCase(); const name = s(fd, 'name_en');
  if (!sku || !name) redirect(`${back}?err=required`);
  const price = n(fd, 'price'); const sale = n(fd, 'sale_price'); const cost = n(fd, 'purchase_price'); const stock = n(fd, 'stock_quantity');
  if (price === 'bad' || price === null || sale === 'bad' || cost === 'bad' || stock === 'bad') redirect(`${back}?err=invalid_amount`);
  if (sale !== null && sale > price) redirect(`${back}?err=sale_above_price`);
  const availability = s(fd, 'availability'); if (!['auto', 'in_stock', 'out_of_stock', 'preorder'].includes(availability)) redirect(`${back}?err=invalid`);
  const row = {
    sku, name_en: name, name_ar: s(fd, 'name_ar') || null, name_ur: s(fd, 'name_ur') || null,
    description_en: s(fd, 'description_en') || null, description_ar: s(fd, 'description_ar') || null, description_ur: s(fd, 'description_ur') || null,
    category_id: uuidOk(s(fd, 'category_id')) ? s(fd, 'category_id') : null,
    price, sale_price: sale, purchase_price: cost, stock_quantity: Math.floor(stock ?? 0), availability,
    is_active: fd.get('is_active') === 'on', is_featured: fd.get('is_featured') === 'on',
  };
  const sb = createClient(); let pid = id;
  if (isNew) {
    const { data, error } = await sb.from('products').insert({ ...row, slug: `${slugify(name) || 'product'}-${slugify(sku)}` }).select('id').single();
    if (error || !data) redirect(`${back}?err=${error?.code === '23505' ? 'duplicate' : errorCode(error?.message)}`);
    pid = data.id;
  } else {
    const { error } = await sb.from('products').update(row).eq('id', id);
    if (error) redirect(`${back}?err=${error.code === '23505' ? 'duplicate' : errorCode(error.message)}`);
    await sb.from('product_destinations').delete().eq('product_id', id);
  }
  const dests = fd.getAll('destination_ids').map(String).filter(uuidOk);
  if (dests.length) await sb.from('product_destinations').insert(dests.map((d) => ({ product_id: pid, destination_id: d })));
  const { count } = await sb.from('product_images').select('id', { count: 'exact', head: true }).eq('product_id', pid).eq('is_primary', true);
  const files = fd.getAll('images').filter((x): x is File => x instanceof File);
  const imgErr = await uploadImages(pid, files, (count ?? 0) > 0);
  revalidatePath(base); refreshShop();
  redirect(`${base}/${pid}?${imgErr ? `err=${imgErr}` : 'ok=1'}`);
}

export async function imageAction(fd: FormData) {
  const locale = loc(fd); await requireOffice(locale, 'products.manage');
  const pid = s(fd, 'product_id'); const iid = s(fd, 'image_id'); const op = s(fd, 'op'); const back = `/${locale}/admin/products/${pid}`;
  if (!uuidOk(pid) || !uuidOk(iid)) redirect(`${back}?err=failed`);
  const sb = createClient();
  if (op === 'primary') {
    await sb.from('product_images').update({ is_primary: false }).eq('product_id', pid);
    const { error } = await sb.from('product_images').update({ is_primary: true }).eq('id', iid).eq('product_id', pid);
    if (error) redirect(`${back}?err=${errorCode(error.message)}`);
  } else if (op === 'delete') {
    const { data } = await sb.from('product_images').select('storage_path,is_primary').eq('id', iid).eq('product_id', pid).maybeSingle();
    if (data) {
      await sb.storage.from('product-images').remove([data.storage_path]);
      await sb.from('product_images').delete().eq('id', iid);
      if (data.is_primary) { const { data: nx } = await sb.from('product_images').select('id').eq('product_id', pid).order('sort_order').limit(1); if (nx?.[0]) await sb.from('product_images').update({ is_primary: true }).eq('id', nx[0].id); }
    }
  }
  refreshShop(); redirect(`${back}?ok=1`);
}

export async function deleteProductAction(fd: FormData) {
  const locale = loc(fd); await requireOffice(locale, 'products.manage');
  const id = s(fd, 'id'); const base = `/${locale}/admin/products`; if (!uuidOk(id)) redirect(`${base}?err=failed`);
  const sb = createClient();
  const { data: imgs } = await sb.from('product_images').select('storage_path').eq('product_id', id);
  const { error } = await sb.from('products').delete().eq('id', id);
  if (error) redirect(`${base}/${id}?err=${errorCode(error.message)}`);
  if (imgs?.length) await sb.storage.from('product-images').remove(imgs.map((i) => i.storage_path));
  revalidatePath(base); refreshShop(); redirect(`${base}?ok=1`);
}
