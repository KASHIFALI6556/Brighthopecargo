'use server';
import { revalidatePath } from 'next/cache';
import { str, uuidOk } from '@/lib/admin/util';
import { errorCode } from '@/lib/admin/act';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

export interface CState { error?: string; ok?: boolean }
export async function updateCustomerAction(_: CState, fd: FormData): Promise<CState> {
  const lv = fd.get('locale'); const locale: Locale = typeof lv === 'string' && isLocale(lv) ? lv : defaultLocale;
  await requireOffice(locale, 'customers.manage');
  const id = str(fd, 'id'); if (!uuidOk(id)) return { error: 'failed' };
  const name = str(fd, 'full_name'); if (name.length < 2) return { error: 'failed' };
  const email = str(fd, 'email');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'invalid_email' };
  const { error } = await createClient().from('customers').update({ full_name: name, phone: str(fd, 'phone') || null, cpr: str(fd, 'cpr') || null, address: str(fd, 'address') || null, email: email || null, notes: str(fd, 'notes') || null }).eq('id', id);
  if (error) return { error: errorCode(error.message) };
  revalidatePath(`/${locale}/admin/customers`);
  return { ok: true };
}
