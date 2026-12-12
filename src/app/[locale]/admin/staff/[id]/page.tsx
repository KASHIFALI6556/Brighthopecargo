import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { updateStaffAction, staffPasswordAction, staffActiveAction, permissionsAction } from '../actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { one, uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
export default async function StaffDetail({ params, searchParams }: { params: { locale: Locale; id: string }; searchParams: { ok?: string; err?: string } }) {
  const me = await requireOffice(params.locale, 'staff.manage'); if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const { data: u } = await sb.from('profiles').select('id,username,email,full_name,phone,is_active,last_login_at,must_change_password,role:roles(code)').eq('id', params.id).maybeSingle(); if (!u) notFound();
  const role = one<{ code: string }>(u.role)?.code ?? ''; if (!['super_admin', 'manager', 'staff'].includes(role)) notFound();
  const [{ data: st }, { data: perms }, { data: ov }, { data: hist }] = await Promise.all([
    sb.from('staff').select('job_title').eq('profile_id', u.id).maybeSingle(), sb.from('permissions').select('id,code,module,description').order('module').order('code'),
    sb.from('user_permissions').select('permission_id,granted').eq('user_id', u.id), sb.from('login_history').select('id,success,reason,ip,created_at').eq('user_id', u.id).order('created_at', { ascending: false }).limit(15)]);
  const ovMap = new Map((ov ?? []).map((o) => [o.permission_id, o.granted]));
  const isSA = me.role === 'super_admin'; const canEditRole = isSA; const editable = isSA || role === 'staff';
  return (
    <div className="space-y-5">
      <Link href={`/${L}/admin/staff`} className="text-sm font-medium text-royal-700 hover:underline">← {t('a.nav.staff')}</Link>
      <h1 className="text-2xl font-bold">{u.full_name ?? u.username} <span className="text-sm font-normal text-navy-700/70" dir="ltr">@{u.username} · {u.email}</span></h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      {!editable ? <Alert variant="info">{t('a.err.forbidden')}</Alert> : <>
        <Card><CardHeader><CardTitle>{t('a.cu.details')}</CardTitle></CardHeader><CardBody><form action={updateStaffAction} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={u.id} />
          <label className="text-sm font-medium">{t('a.st.fullName')}<input name="full_name" defaultValue={u.full_name ?? ''} required className={cls} /></label><label className="text-sm font-medium">{t('a.cu.col.mobile')}<input name="phone" defaultValue={u.phone ?? ''} className={cls} dir="ltr" /></label>
          <label className="text-sm font-medium">{t('a.st.jobTitle')}<input name="job_title" defaultValue={st?.job_title ?? ''} className={cls} /></label>
          <label className="text-sm font-medium">{t('a.st.role')}<select name="role" defaultValue={role} disabled={!canEditRole} className={cls}>{['staff', 'manager', 'super_admin'].map((r) => <option key={r} value={r}>{t(`a.st.r.${r}`)}</option>)}</select></label>
          <div className="sm:col-span-2"><Button type="submit">{t('a.save')}</Button></div></form></CardBody></Card>
        <div className="grid gap-5 md:grid-cols-2">
          <Card><CardHeader><CardTitle>{t('a.st.resetPassword')}</CardTitle></CardHeader><CardBody><form action={staffPasswordAction} className="space-y-3"><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={u.id} />
            <label className="block text-sm font-medium">{t('a.st.tempPassword')}<input name="password" required minLength={8} autoComplete="new-password" className={cls} dir="ltr" /></label><p className="text-xs text-navy-700/70">{t('a.st.tempHint')}</p><Button type="submit" variant="secondary">{t('a.st.resetPassword')}</Button></form></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.f.is_active')}: {u.is_active ? '✓' : '—'}</CardTitle></CardHeader><CardBody><form action={staffActiveAction}><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={u.id} /><input type="hidden" name="active" value={u.is_active ? '0' : '1'} />
            <Button type="submit" variant={u.is_active ? 'danger' : 'primary'}>{u.is_active ? t('a.st.deactivate') : t('a.st.activate')}</Button></form></CardBody></Card></div>
        {isSA && role !== 'super_admin' && <Card><CardHeader><CardTitle>{t('a.st.permissions')}</CardTitle></CardHeader><CardBody><p className="mb-3 text-sm text-navy-700/70">{t('a.st.permHint')}</p>
          <form action={permissionsAction}><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={u.id} />
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{perms?.map((p) => { const v = ovMap.has(p.id) ? (ovMap.get(p.id) ? 'allow' : 'deny') : 'default'; return (
              <label key={p.id} className="flex items-center justify-between gap-2 text-sm"><span><span className="font-medium" dir="ltr">{p.code}</span><span className="block text-xs text-navy-700/70">{p.description}</span></span>
                <select name={`p:${p.code}`} defaultValue={v} className="h-8 rounded-lg border border-navy-100 bg-white px-1 text-xs"><option value="default">{t('a.st.pDefault')}</option><option value="allow">{t('a.st.pAllow')}</option><option value="deny">{t('a.st.pDeny')}</option></select></label>); })}</div>
            <div className="mt-4"><Button type="submit">{t('a.save')}</Button></div></form></CardBody></Card>}</>}
      <Card><CardHeader><CardTitle>{t('a.st.loginHistory')}</CardTitle></CardHeader><CardBody><ul className="divide-y divide-navy-100 text-sm">{(hist ?? []).length === 0 && <li>—</li>}{hist?.map((h) => <li key={h.id} className="flex justify-between py-1.5"><span>{h.success ? '✓' : '✗'} <span dir="ltr">{h.ip ?? ''}</span> {h.reason ?? ''}</span><span className="text-navy-700/70">{formatDateTime(h.created_at, L)}</span></li>)}</ul></CardBody></Card>
    </div>
  );
}
