'use server';
import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { errorCode } from '@/lib/admin/act';
import { uuidOk } from '@/lib/admin/util';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
const loc = (fd: FormData): Locale => { const v = s(fd, 'locale'); return isLocale(v) ? v : defaultLocale; };
const FILES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

export async function saveExpenseAction(fd: FormData) {
  const locale = loc(fd); const profile = await requireOffice(locale, 'expenses.manage');
  const base = `/${locale}/admin/expenses`; const id = s(fd, 'id'); const sb = createClient();
  const amount = Number(s(fd, 'amount')); const desc = s(fd, 'description'); const date = s(fd, 'expense_date');
  if (!uuidOk(s(fd, 'category_id')) || desc.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) redirect(`${base}?err=required`);
  if (!(amount > 0) || amount > 10_000_000) redirect(`${base}?err=invalid_amount`);
  const method = s(fd, 'method'); if (!['cash', 'bank_transfer', 'online', 'other'].includes(method)) redirect(`${base}?err=invalid`);
  const row: Record<string, unknown> = { category_id: s(fd, 'category_id'), description: desc, amount, expense_date: date, method };
  const file = fd.get('attachment');
  if (file instanceof File && file.size > 0) {
    const ext = FILES[file.type]; if (!ext || file.size > 5 * 1024 * 1024) redirect(`${base}?err=bad_file`);
    const path = `${date.slice(0, 7)}/${randomUUID()}.${ext}`;
    const up = await sb.storage.from('expense-files').upload(path, file, { contentType: file.type });
    if (up.error) redirect(`${base}?err=upload_failed`);
    row.attachment_path = path;
  }
  const { error } = uuidOk(id) ? await sb.from('expenses').update(row).eq('id', id) : await sb.from('expenses').insert({ ...row, recorded_by: profile.id });
  if (error) redirect(`${base}?err=${errorCode(error.message)}`);
  revalidatePath(base); redirect(`${base}?ok=1`);
}

export async function deleteExpenseAction(fd: FormData) {
  const locale = loc(fd); await requireOffice(locale, 'expenses.manage');
  const id = s(fd, 'id'); const base = `/${locale}/admin/expenses`; if (!uuidOk(id)) redirect(base);
  const sb = createClient(); const { data } = await sb.from('expenses').select('attachment_path').eq('id', id).maybeSingle();
  const { error } = await sb.from('expenses').delete().eq('id', id);
  if (error) redirect(`${base}?err=${errorCode(error.message)}`);
  if (data?.attachment_path) await sb.storage.from('expense-files').remove([data.attachment_path]);
  revalidatePath(base); redirect(`${base}?ok=1`);
}
