'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { writeSettings } from '@/lib/admin/settings-actions';
import { COMPANY_FORM_KEYS } from '@/lib/admin/settings';
import { requireOffice } from '@/lib/auth/session';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

export async function saveSettingsAction(fd: FormData) {
  const lv = String(fd.get('locale') ?? ''); const locale: Locale = isLocale(lv) ? lv : defaultLocale;
  const me = await requireOffice(locale, 'settings.manage'); const back = `/${locale}/admin/settings`;
  const err = await writeSettings(me.id, fd, COMPANY_FORM_KEYS, (p) => me.permissions.includes(p) || me.role === 'super_admin');
  revalidatePath(`/${locale}`, 'layout'); redirect(`${back}?${err ? `err=${err}` : 'ok=1'}`);
}
