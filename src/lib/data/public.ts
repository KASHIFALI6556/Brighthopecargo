import 'server-only';
import { createPublicClient, publicStorageUrl } from '@/lib/supabase/public';
import { hasSupabaseEnv } from '@/lib/supabase/env';

type Row = Record<string, unknown>;
async function safe<T>(label: string, fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>, fallback: T): Promise<T> {
  if (!hasSupabaseEnv()) return fallback;
  try {
    const { data, error } = await fn();
    if (error) { console.error(`[data] ${label}: ${error.message}`); return fallback; }
    return data ?? fallback;
  } catch (e) { console.error(`[data] ${label} failed`, e); return fallback; }
}

export interface BookingCity { id: string; name_en: string; name_ar: string | null; name_ur: string | null }
export interface BookingDestination { id: string; code: string; name_en: string; name_ar: string | null; name_ur: string | null; cities: BookingCity[] }
export interface Option { id: string; code: string; name_en: string; name_ar: string | null; name_ur: string | null }

export async function getBookingOptions() {
  const db = createPublicClient();
  const [destinations, boxSizes, modes] = await Promise.all([
    safe<BookingDestination[]>('destinations', () => db.from('destinations').select('id,code,name_en,name_ar,name_ur,cities(id,name_en,name_ar,name_ur,is_active)')
      .eq('accepts_bookings', true).eq('is_active', true).order('sort_order') as never, []),
    safe<Option[]>('box_sizes', () => db.from('box_sizes').select('id,code,name_en,name_ar,name_ur').eq('is_active', true).order('sort_order') as never, []),
    safe<Option[]>('shipping_modes', () => db.from('shipping_modes').select('id,code,name_en,name_ar,name_ur').eq('is_active', true).order('sort_order') as never, []),
  ]);
  const cleaned = destinations.map((d) => ({
    ...d,
    cities: ((d.cities as unknown as (BookingCity & { is_active: boolean })[]) ?? []).filter((c) => c.is_active).sort((a, b) => a.name_en.localeCompare(b.name_en)),
  }));
  return { destinations: cleaned, boxSizes, modes };
}

export interface CargoItem { id: string; name_en: string; name_ar: string | null; name_ur: string | null; sort_order: number }
export interface CargoCategory { id: string; slug: string; name_en: string; name_ar: string | null; name_ur: string | null; items: CargoItem[] }

export async function getCargoCatalog(): Promise<CargoCategory[]> {
  const rows = await safe<Row[]>('cargo catalogue', () => createPublicClient().from('cargo_item_categories')
    .select('id,slug,name_en,name_ar,name_ur,sort_order,cargo_items(id,name_en,name_ar,name_ur,sort_order,is_active)')
    .eq('is_active', true).order('sort_order') as never, []);
  return rows.map((r) => ({
    id: r.id as string, slug: r.slug as string, name_en: r.name_en as string, name_ar: r.name_ar as string | null, name_ur: r.name_ur as string | null,
    items: ((r.cargo_items as (CargoItem & { is_active: boolean })[]) ?? []).filter((i) => i.is_active).sort((a, b) => a.sort_order - b.sort_order),
  })).filter((c) => c.items.length > 0);
}

export interface Product {
  id: string; sku: string; name_en: string; name_ar: string | null; name_ur: string | null;
  description_en: string | null; description_ar: string | null; description_ur: string | null;
  price: number | null; originalPrice: number | null; availability: string; currency: string; stock_quantity: number; is_featured: boolean;
  category: { name_en: string; name_ar: string | null; name_ur: string | null } | null;
  imageUrl: string | null;
}

export async function getProducts(): Promise<Product[]> {
  const rows = await safe<Row[]>('products', () => createPublicClient().from('products')
    .select('id,sku,name_en,name_ar,name_ur,description_en,description_ar,description_ur,price,sale_price,availability,currency,stock_quantity,is_featured,category:product_categories(name_en,name_ar,name_ur),images:product_images(storage_path,is_primary,sort_order)')
    .eq('is_active', true).order('is_featured', { ascending: false }).order('name_en') as never, []);
  return rows.map((r) => {
    const imgs = ((r.images as { storage_path: string; is_primary: boolean; sort_order: number }[]) ?? []).sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
    const cat = Array.isArray(r.category) ? r.category[0] : r.category;
    const base = r.price === null ? null : Number(r.price); const sale = r.sale_price === null || r.sale_price === undefined ? null : Number(r.sale_price);
    const onSale = sale !== null && base !== null && sale < base;
    return { ...(r as unknown as Product), price: onSale ? sale : base, originalPrice: onSale ? base : null, availability: String(r.availability ?? 'auto'), category: (cat as Product['category']) ?? null,
      imageUrl: imgs[0] ? publicStorageUrl('product-images', imgs[0].storage_path) : null };
  });
}

export interface Service {
  id: string; code: string; kind: 'service' | 'packing'; show_in_cart: boolean; price: number | null;
  name_en: string; name_ar: string | null; name_ur: string | null;
  description_en: string | null; description_ar: string | null; description_ur: string | null;
}
export async function getServices(): Promise<Service[]> {
  const rows = await safe<Row[]>('services', () => createPublicClient().from('services')
    .select('id,code,kind,show_in_cart,price,name_en,name_ar,name_ur,description_en,description_ar,description_ur')
    .eq('is_active', true).order('sort_order') as never, []);
  return rows.map((r) => ({ ...(r as unknown as Service), price: r.price === null ? null : Number(r.price) }));
}

export interface PublicDestination { code: string; name_en: string; name_ar: string | null; name_ur: string | null; accepts_bookings: boolean; cities: { name_en: string }[] }
export async function getPublicDestinations(): Promise<PublicDestination[]> {
  const rows = await safe<Row[]>('public destinations', () => createPublicClient().from('destinations')
    .select('code,name_en,name_ar,name_ur,accepts_bookings,cities(name_en,is_active)')
    .eq('is_active', true).eq('show_public', true).order('sort_order') as never, []);
  return rows.map((r) => ({ ...(r as unknown as PublicDestination),
    cities: ((r.cities as { name_en: string; is_active: boolean }[]) ?? []).filter((c) => c.is_active).sort((a, b) => a.name_en.localeCompare(b.name_en)) }));
}

export interface BankAccount { id: string; bank_name: string; account_name: string; account_number: string; iban: string | null; swift_code: string | null; currency: string }
export const getBankAccounts = () => safe<BankAccount[]>('bank accounts', () => createPublicClient().from('bank_accounts')
  .select('id,bank_name,account_name,account_number,iban,swift_code,currency').eq('is_active', true).eq('is_public', true).order('sort_order') as never, []);

export async function getPublicSettings(): Promise<Record<string, unknown>> {
  const rows = await safe<{ key: string; value: unknown }[]>('settings', () => createPublicClient().from('company_settings').select('key,value').eq('is_public', true) as never, []);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

// ---------- Website-management (CMS) data ----------
export interface LiveCompany { name: string; tagline: string; email: string; whatsapp: { display: string; e164: string; url: string }[]; address: string; logoUrl: string | null }
const fmtPhone = (e: string) => { const d = e.replace(/\D/g, ''); return d.startsWith('973') && d.length === 11 ? `+973 ${d.slice(3, 7)} ${d.slice(7)}` : e; };

/** Company facts: values edited in Settings override the built-in defaults (src/config/company.ts). */
export async function getCompanyLive(fallback: { name: string; tagline: string; email: string; whatsapp: readonly { display: string; e164: string; url: string }[]; address: string }): Promise<LiveCompany> {
  const s = await getPublicSettings(); const str = (k: string) => (typeof s[k] === 'string' && (s[k] as string).trim() ? (s[k] as string).trim() : null);
  const wa = Array.isArray(s.whatsapp) ? (s.whatsapp as unknown[]).filter((x): x is string => typeof x === 'string' && /^\+[1-9]\d{7,14}$/.test(x)) : [];
  const logo = str('logo_path');
  return { name: str('company_name') ?? fallback.name, tagline: str('tagline') ?? fallback.tagline, email: str('email') ?? fallback.email,
    whatsapp: wa.length ? wa.map((e) => ({ display: fmtPhone(e), e164: e, url: `https://wa.me/${e.replace(/\D/g, '')}` })) : [...fallback.whatsapp], address: str('address') ?? fallback.address,
    logoUrl: logo ? publicStorageUrl('site-assets', logo) : null };
}
export const pickSetting = (s: Record<string, unknown>, base: string, locale: string): string | null => { const v = s[`${base}_${locale}`] ?? s[`${base}_en`]; return typeof v === 'string' && v.trim() ? v.trim() : null; };

export interface Banner { id: string; title_en: string; title_ar: string | null; title_ur: string | null; subtitle_en: string | null; subtitle_ar: string | null; subtitle_ur: string | null; link_url: string | null; imageUrl: string | null }
export async function getBanners(): Promise<Banner[]> {
  const rows = await safe<Row[]>('banners', () => createPublicClient().from('banners').select('id,title_en,title_ar,title_ur,subtitle_en,subtitle_ar,subtitle_ur,link_url,image_path').eq('is_active', true).order('sort_order') as never, []);
  return rows.map((r) => ({ ...(r as unknown as Banner), imageUrl: r.image_path ? publicStorageUrl('site-assets', String(r.image_path)) : null }));
}
export async function getAnnouncements() {
  const rows = await safe<Row[]>('announcements', () => createPublicClient().from('announcements').select('id,message_en,message_ar,message_ur,link_url,starts_at,ends_at').eq('is_active', true).order('created_at', { ascending: false }) as never, []);
  const now = Date.now();
  return rows.filter((r) => (!r.starts_at || new Date(String(r.starts_at)).getTime() <= now) && (!r.ends_at || new Date(String(r.ends_at)).getTime() >= now)) as unknown as { id: string; message_en: string; message_ar: string | null; message_ur: string | null; link_url: string | null }[];
}
export async function getFaqs() {
  return safe<Row[]>('faqs', () => createPublicClient().from('faqs').select('id,question_en,question_ar,question_ur,answer_en,answer_ar,answer_ur').eq('is_active', true).order('sort_order') as never, []) as Promise<{ id: string; question_en: string; question_ar: string | null; question_ur: string | null; answer_en: string; answer_ar: string | null; answer_ur: string | null }[]>;
}
