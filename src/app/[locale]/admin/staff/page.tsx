import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { createStaffAction } from './actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
export default async function StaffPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { ok?: string; err?: string } }) {
  const me = await requireOffice(params.locale, 'staff.manage'); const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const { data, error } = await sb.from('profiles').select('id,username,email,full_name,phone,is_active,last_login_at,role:roles!inner(code)').in('role.code', ['super_admin', 'manager', 'staff']).order('created_at');
  return (
    <div className="space-y-5"><h1 className="text-2xl font-bold">{t('a.nav.staff')}</h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}{error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <Card><CardBody><details><summary className="cursor-pointer font-semibold text-royal-700">+ {t('a.st.add')}</summary>
        <form action={createStaffAction} className="mt-4 grid gap-3 sm:grid-cols-2"><input type="hidden" name="locale" value={L} />
          <label className="text-sm font-medium">{t('a.st.fullName')} *<input name="full_name" required className={cls} /></label>
          <label className="text-sm font-medium">{t('a.st.username')} *<input name="username" required pattern="[a-z0-9_.\-]{3,32}" className={cls} dir="ltr" /></label>
          <label className="text-sm font-medium">{t('a.cu.col.email')} *<input name="email" type="email" required className={cls} dir="ltr" /></label>
          <label className="text-sm font-medium">{t('a.cu.col.mobile')}<input name="phone" className={cls} dir="ltr" /></label>
          <label className="text-sm font-medium">{t('a.st.role')}<select name="role" className={cls} defaultValue="staff">{(me.role === 'super_admin' ? ['staff', 'manager', 'super_admin'] : ['staff']).map((r) => <option key={r} value={r}>{t(`a.st.r.${r}`)}</option>)}</select></label>
          <label className="text-sm font-medium">{t('a.st.jobTitle')}<input name="job_title" className={cls} /></label>
          <label className="text-sm font-medium sm:col-span-2">{t('a.st.tempPassword')} *<input name="password" required minLength={8} autoComplete="new-password" className={cls} dir="ltr" /><span className="text-xs text-navy-700/70">{t('a.st.tempHint')}</span></label>
          <div className="sm:col-span-2"><Button type="submit">{t('a.save')}</Button></div></form></details></CardBody></Card>
      <TableWrap><Table><THead><tr><TH>{t('a.st.fullName')}</TH><TH>{t('a.st.username')}</TH><TH>{t('a.st.role')}</TH><TH>{t('a.cu.col.mobile')}</TH><TH>{t('a.st.lastLogin')}</TH><TH>{t('a.f.is_active')}</TH></tr></THead>
        <tbody>{data?.map((u) => <TR key={u.id}><TD><Link className="font-medium text-royal-700 hover:underline" href={`/${L}/admin/staff/${u.id}`}>{u.full_name ?? u.username}</Link></TD><TD dir="ltr">{u.username}</TD><TD>{t(`a.st.r.${one<{ code: string }>(u.role)?.code}`)}</TD><TD dir="ltr">{u.phone ?? '—'}</TD><TD>{u.last_login_at ? formatDateTime(u.last_login_at, L) : '—'}</TD><TD>{u.is_active ? '✓' : '—'}</TD></TR>)}</tbody></Table></TableWrap>
    </div>
  );
}
