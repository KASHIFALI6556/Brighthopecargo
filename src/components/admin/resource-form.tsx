import { saveResourceAction, deleteResourceAction } from '@/app/[locale]/admin/manage/actions';
import { Button } from '@/components/ui/button';
import type { Resource } from '@/lib/admin/resources';

type T = (k: string, v?: Record<string, string | number>) => string;
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';

/** Server-rendered form (native <form action={serverAction}>), used for both "add" and "edit". */
export function ResourceForm({ res, locale, t, options, row }: { res: Resource; locale: string; t: T; options: Record<string, { value: string; label: string }[]>; row?: Record<string, unknown> }) {
  const v = (n: string) => (row?.[n] === null || row?.[n] === undefined ? '' : String(row[n]));
  const dt = (n: string) => (row?.[n] ? new Date(String(row[n])).toISOString().slice(0, 16) : '');
  return (
    <div className="space-y-3">
      <form action={saveResourceAction} encType="multipart/form-data" className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="resource" value={res.slug} />{row && <input type="hidden" name="id" value={String(row.id)} />}
        {res.fields.map((f) => {
          const label = t(`a.f.${f.name}`);
          if (f.type === 'bool') return <label key={f.name} className="flex items-center gap-2 pt-6 text-sm font-medium"><input type="checkbox" name={f.name} defaultChecked={row ? Boolean(row[f.name]) : f.name === 'is_active'} />{label}</label>;
          const wrap = f.type === 'textarea' ? 'sm:col-span-2' : '';
          return (
            <label key={f.name} className={`text-sm font-medium ${wrap}`}>{label}{f.required && ' *'}
              {f.type === 'textarea' ? <textarea name={f.name} defaultValue={v(f.name)} required={f.required} rows={3} className={cls} />
                : f.type === 'select' && !f.choices ? <select name={f.name} defaultValue={v(f.name)} required={f.required} className={cls}><option value="" />{(options[f.name] ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                : f.type === 'select' && f.choices ? <select name={f.name} defaultValue={v(f.name)} required={f.required} className={cls}>{f.choices.map((c) => <option key={c} value={c}>{c}</option>)}</select>
                : f.type === 'image' ? <><input type="file" name={f.name} accept="image/jpeg,image/png,image/webp" className={cls} />{v(f.name) && <span className="text-xs text-navy-700/70" dir="ltr">{v(f.name)}</span>}</>
                : f.type === 'datetime' ? <input type="datetime-local" name={f.name} defaultValue={dt(f.name)} className={cls} />
                : <input type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} step={f.type === 'number' ? f.step ?? 'any' : undefined} name={f.name} defaultValue={v(f.name)} required={f.required} dir={f.ltr ? 'ltr' : undefined} className={cls} />}
            </label>);
        })}
        <div className="sm:col-span-2"><Button type="submit">{t('a.save')}</Button></div>
      </form>
      {row && res.canDelete && (
        <form action={deleteResourceAction}><input type="hidden" name="locale" value={locale} /><input type="hidden" name="resource" value={res.slug} /><input type="hidden" name="id" value={String(row.id)} />
          <Button type="submit" variant="danger" size="sm">{t('a.delete')}</Button></form>)}
    </div>
  );
}
