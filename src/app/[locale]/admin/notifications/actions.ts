'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

export async function markAllReadAction(fd: FormData) {
  const lv = String(fd.get('locale') ?? ''); const locale: Locale = isLocale(lv) ? lv : defaultLocale;
  await requireOffice(locale);
  await createClient().from('notifications').update({ is_read: true, read_at: new Date().toISOString() }).eq('is_read', false);
  revalidatePath(`/${locale}/admin/notifications`); redirect(`/${locale}/admin/notifications`);
}
