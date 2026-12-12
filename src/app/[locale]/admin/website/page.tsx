import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { saveWebsiteTextAction, uploadLogoAction, resetLogoAction } from './actions';
import { requireOffice } from '@/lib/auth/session';
import { getT } from '@/lib/i18n/get-dictionary';
import { readAllSettings } from '@/lib/admin/settings-actions';
import { publicStorageUrl } from '@/lib/supabase/public';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
const SECTIONS = ['banners', 'announcements', 'faqs', 'services', 'destinations', 'bank-accounts', 'categories'];
export default async function WebsitePage({ params, searchParams }: { params: { locale: Locale }; searchParams: { ok?: string; err?: string } }) {
  await requireOffice(params.locale, 'website.manage'); const t = await getT(params.locale); const L = params.locale; const s = await readAllSettings();
  const v = (k: string) => (typeof s[k] === 'string' ? (s[k] as string) : ''); const logo = v('logo_path');
  return (
    <div className="space-y-5"><h1 className="text-2xl font-bold">{t('a.nav.website')}</h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{SECTIONS.map((r) => <Link key={r} href={`/${L}/admin/manage/${r}`} className="rounded-xl border border-navy-100 bg-white p-4 font-semibold text-navy-900 shadow-sm hover:border-royal-600">{t(`a.res.${r}`)}</Link>)}
        <Link href={`/${L}/admin/products`} className="rounded-xl border border-navy-100 bg-white p-4 font-semibold text-navy-900 shadow-sm hover:border-royal-600">{t('a.nav.products')}</Link><Link href={`/${L}/admin/settings`} className="rounded-xl border border-navy-100 bg-white p-4 font-semibold text-navy-900 shadow-sm hover:border-royal-600">{t('a.set.company')}</Link></div>
      <Card><CardHeader><CardTitle>{t('a.web.logo')}</CardTitle></CardHeader><CardBody className="flex flex-wrap items-center gap-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo ? publicStorageUrl('site-assets', logo) : '/brand/logo-circle.png'} alt="" className="h-20 w-20 rounded-full object-cover shadow" />
        <form action={uploadLogoAction} encType="multipart/form-data" className="flex flex-wrap items-center gap-3"><input type="hidden" name="locale" value={L} /><input type="file" name="logo" accept="image/png,image/jpeg,image/webp" required className="text-sm" /><Button type="submit" size="sm">{t('a.web.upload')}</Button></form>
        {logo && <form action={resetLogoAction}><input type="hidden" name="locale" value={L} /><Button type="submit" size="sm" variant="secondary">{t('a.web.resetLogo')}</Button></form>}<p className="w-full text-xs text-navy-700/70">{t('a.web.logoHint')}</p></CardBody></Card>
      <Card><CardHeader><CardTitle>{t('a.web.texts')}</CardTitle></CardHeader><CardBody><form action={saveWebsiteTextAction} className="space-y-5"><input type="hidden" name="locale" value={L} />
        {(['home_title', 'home_subtitle'] as const).map((b) => <div key={b} className="grid gap-3 sm:grid-cols-3">{(['en', 'ar', 'ur'] as const).map((l) => <label key={l} className="text-sm font-medium">{t(`a.set.${b}`)} ({l.toUpperCase()})<input name={`${b}_${l}`} defaultValue={v(`${b}_${l}`)} maxLength={300} dir={l === 'en' ? 'ltr' : 'rtl'} className={cls} /></label>)}</div>)}
        <p className="text-xs text-navy-700/70">{t('a.web.emptyDefault')}</p>
        {(['en', 'ar', 'ur'] as const).map((l) => <label key={l} className="block text-sm font-medium">{t('a.set.terms')} ({l.toUpperCase()})<textarea name={`terms_${l}`} rows={8} defaultValue={v(`terms_${l}`)} dir={l === 'en' ? 'ltr' : 'rtl'} className={cls} /></label>)}
        <Button type="submit">{t('a.save')}</Button></form></CardBody></Card>
    </div>
  );
}
