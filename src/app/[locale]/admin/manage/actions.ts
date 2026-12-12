'use server';
import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { RESOURCES } from '@/lib/admin/resources';
import { errorCode } from '@/lib/admin/act';
import { uuidOk } from '@/lib/admin/util';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const IMG = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function saveResourceAction(fd: FormData) {
  const lv = String(fd.get('locale') ?? ''); const locale: Locale = isLocale(lv) ? lv : defaultLocale;
  const slug = String(fd.get('resource') ?? ''); const res = RESOURCES[slug];
  if (!res) redirect(`/${locale}/admin`);
  await requireOffice(locale, res.manage);
  const back = `/${locale}/admin/manage/${slug}`;
  const sb = createClient(); const row: Record<string, unknown> = {};
  for (const f of res.fields) {
    const raw = fd.get(f.name);
    if (f.type === 'bool') { row[f.name] = fd.get(f.name) === 'on'; continue; }
    if (f.type === 'image') {
      const file = raw instanceof File && raw.size > 0 ? raw : null;
      if (file) {
        if (!IMG.has(file.type) || file.size > 5 * 1024 * 1024) redirect(`${back}?err=bad_file`);
        const path = `${slug}/${randomUUID()}.${file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'}`;
        const up = await sb.storage.from(res.bucket ?? 'site-assets').upload(path, file, { contentType: file.type });
        if (up.error) redirect(`${back}?err=upload_failed`);
        row[f.name] = path;
      }
      continue;
    }
    const v = typeof raw === 'string' ? raw.trim() : '';
    if (v === '') { if (f.required) redirect(`${back}?err=required`); row[f.name] = null; continue; }
    if (f.type === 'number') { const n = Number(v); if (!Number.isFinite(n)) redirect(`${back}?err=invalid`); row[f.name] = n; }
    else if (f.type === 'datetime') { const d = new Date(v); if (Number.isNaN(d.getTime())) redirect(`${back}?err=invalid`); row[f.name] = d.toISOString(); }
    else row[f.name] = v;
  }
  const id = String(fd.get('id') ?? '');
  const q = id && uuidOk(id) ? sb.from(res.table).update(row).eq('id', id) : sb.from(res.table).insert(row);
  const { error } = await q;
  if (error) redirect(`${back}?err=${error.code === '23505' ? 'duplicate' : errorCode(error.message)}`);
  revalidatePath(back); revalidatePath(`/${locale}`, 'layout');
  redirect(`${back}?ok=1`);
}

export async function deleteResourceAction(fd: FormData) {
  const lv = String(fd.get('locale') ?? ''); const locale: Locale = isLocale(lv) ? lv : defaultLocale;
  const slug = String(fd.get('resource') ?? ''); const res = RESOURCES[slug];
  if (!res || !res.canDelete) redirect(`/${locale}/admin`);
  await requireOffice(locale, res.manage);
  const id = String(fd.get('id') ?? ''); const back = `/${locale}/admin/manage/${slug}`;
  if (!uuidOk(id)) redirect(`${back}?err=failed`);
  const { error } = await createClient().from(res.table).delete().eq('id', id);
  if (error) redirect(`${back}?err=${error.code === '23503' ? 'in_use' : errorCode(error.message)}`);
  revalidatePath(back); redirect(`${back}?ok=1`);
}
