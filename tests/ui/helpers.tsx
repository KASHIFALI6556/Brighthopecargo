import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { I18nProvider } from '@/lib/i18n/provider';
import { CartProvider } from '@/lib/cart/provider';
import { ToastProvider } from '@/components/ui/toast';
import type { Locale } from '@/lib/i18n/config';
import type { BookingDestination, CargoCategory, Option } from '@/lib/data/public';

const dict = (l: Locale) => JSON.parse(readFileSync(`src/lib/i18n/dictionaries/${l}.json`, 'utf8'));
export const renderApp = (ui: React.ReactElement, locale: Locale = 'en') =>
  render(<I18nProvider locale={locale} dictionary={dict(locale)}><ToastProvider><CartProvider>{ui}</CartProvider></ToastProvider></I18nProvider>);

// Real catalogue/options read straight from the database through the REST layer (same RLS as the website).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const get = async <T,>(path: string): Promise<T> => (await (await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })).json()) as T;
export async function loadRealData() {
  const raw = await get<any[]>('cargo_item_categories?select=id,slug,name_en,name_ar,name_ur,sort_order,cargo_items(id,name_en,name_ar,name_ur,sort_order,is_active)&order=sort_order');
  const categories: CargoCategory[] = raw.map((c) => ({ ...c, items: c.cargo_items.filter((i: any) => i.is_active).sort((a: any, b: any) => a.sort_order - b.sort_order) }));
  const destinations = await get<BookingDestination[]>('destinations?select=id,code,name_en,name_ar,name_ur,cities(id,name_en,name_ar,name_ur)&accepts_bookings=eq.true&order=sort_order');
  const boxSizes = await get<Option[]>('box_sizes?select=id,code,name_en,name_ar,name_ur&order=sort_order');
  const modes = await get<Option[]>('shipping_modes?select=id,code,name_en,name_ar,name_ur&order=sort_order');
  return { categories, destinations, boxSizes, modes };
}
