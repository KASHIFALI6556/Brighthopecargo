import { saveProductAction } from '@/app/[locale]/admin/products/actions';
import { Button } from '@/components/ui/button';

type T = (k: string) => string;
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
export interface ProductRow { id?: string; sku?: string; name_en?: string; name_ar?: string | null; name_ur?: string | null; description_en?: string | null; description_ar?: string | null; description_ur?: string | null;
  category_id?: string | null; price?: number | string; sale_price?: number | string | null; purchase_price?: number | string | null; stock_quantity?: number; availability?: string; is_active?: boolean; is_featured?: boolean }

export function ProductForm({ p, locale, t, categories, destinations, selected }: { p?: ProductRow; locale: string; t: T; categories: { id: string; name_en: string }[]; destinations: { id: string; name_en: string }[]; selected: string[] }) {
  const v = (x: unknown) => (x === null || x === undefined ? '' : String(x));
  const F = ({ k, type = 'text', req, step }: { k: keyof ProductRow; type?: string; req?: boolean; step?: string }) => (
    <label className="text-sm font-medium">{t(`a.f.${k}`)}{req && ' *'}<input name={k} type={type} step={step} min={type === 'number' ? 0 : undefined} defaultValue={v(p?.[k])} required={req} className={cls} /></label>);
  return (
    <form action={saveProductAction} encType="multipart/form-data" className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />{p?.id && <input type="hidden" name="id" value={p.id} />}
      <F k="sku" req /><F k="name_en" req /><F k="name_ar" /><F k="name_ur" />
      {(['description_en', 'description_ar', 'description_ur'] as const).map((k) => <label key={k} className="text-sm font-medium sm:col-span-2">{t(`a.f.${k}`)}<textarea name={k} rows={3} defaultValue={v(p?.[k])} className={cls} /></label>)}
      <label className="text-sm font-medium">{t('a.f.category_id')}<select name="category_id" defaultValue={v(p?.category_id)} className={cls}><option value="" />{categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select></label>
      <label className="text-sm font-medium">{t('a.f.availability')}<select name="availability" defaultValue={p?.availability ?? 'auto'} className={cls}>{['auto', 'in_stock', 'out_of_stock', 'preorder'].map((a) => <option key={a} value={a}>{t(`a.f.av_${a}`)}</option>)}</select></label>
      <F k="price" type="number" step="0.001" req /><F k="sale_price" type="number" step="0.001" /><F k="purchase_price" type="number" step="0.001" /><F k="stock_quantity" type="number" step="1" />
      <fieldset className="sm:col-span-2"><legend className="text-sm font-medium">{t('a.f.destinations')} <span className="font-normal text-navy-700/70">({t('a.f.destHint')})</span></legend>
        <div className="mt-2 flex flex-wrap gap-4">{destinations.map((d) => <label key={d.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="destination_ids" value={d.id} defaultChecked={selected.includes(d.id)} />{d.name_en}</label>)}</div></fieldset>
      <label className="text-sm font-medium sm:col-span-2">{t('a.f.images')}<input type="file" name="images" multiple accept="image/jpeg,image/png,image/webp" className={cls} /></label>
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="is_active" defaultChecked={p ? p.is_active : true} />{t('a.f.is_active')}</label>
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="is_featured" defaultChecked={p?.is_featured} />{t('a.f.is_featured')}</label>
      <div className="sm:col-span-2"><Button type="submit">{t('a.save')}</Button></div>
    </form>
  );
}
