'use server';
import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { writeSettings } from '@/lib/admin/settings-actions';
import { SETTINGS } from '@/lib/admin/settings';
import { writeAudit } from '@/lib/audit';
import { requireOffice } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const loc = (fd: FormData): Locale => { const v = String(fd.get('locale') ?? ''); return isLocale(v) ? v : defaultLocale; };

export async function saveWebsiteTextAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'website.manage'); const back = `/${locale}/admin/website`;
  const keys = SETTINGS.filter((s) => s.perm === 'website.manage').map((s) => s.key);
  const err = await writeSettings(me.id, fd, keys, () => true);
  revalidatePath(`/${locale}`, 'layout'); redirect(`${back}?${err ? `err=${err}` : 'ok=1'}`);
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
export async function uploadLogoAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'website.manage'); const back = `/${locale}/admin/website`;
  const f = fd.get('logo'); if (!(f instanceof File) || f.size === 0) redirect(`${back}?err=required`);
  const ext = EXT[f.type]; if (!ext || f.size > 2 * 1024 * 1024) redirect(`${back}?err=bad_file`);
  const db = createAdminClient(); const path = `logo/${randomUUID()}.${ext}`;
  const up = await db.storage.from('site-assets').upload(path, f, { contentType: f.type }); if (up.error) redirect(`${back}?err=upload_failed`);
  await db.from('company_settings').upsert({ key: 'logo_path', value: path, is_public: true, updated_by: me.id }, { onConflict: 'key' });
  await writeAudit({ actorId: me.id, action: 'website.logo', table: 'company_settings', data: { path } });
  revalidatePath(`/${locale}`, 'layout'); redirect(`${back}?ok=1`);
}
export async function resetLogoAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'website.manage');
  await createAdminClient().from('company_settings').delete().eq('key', 'logo_path'); await writeAudit({ actorId: me.id, action: 'website.logo_reset', table: 'company_settings' });
  revalidatePath(`/${locale}`, 'layout'); redirect(`/${locale}/admin/website?ok=1`);
}
