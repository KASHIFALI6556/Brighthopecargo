import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { saveSettingsAction } from './actions';
import { requireOffice } from '@/lib/auth/session';
import { getT } from '@/lib/i18n/get-dictionary';
import { readAllSettings } from '@/lib/admin/settings-actions';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
export default async function SettingsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { ok?: string; err?: string } }) {
  await requireOffice(params.locale, 'settings.manage'); const t = await getT(params.locale); const s = await readAllSettings();
  const str = (k: string) => (typeof s[k] === 'string' ? (s[k] as string) : s[k] === undefined || s[k] === null ? '' : String(s[k]));
  const wa = Array.isArray(s.whatsapp) ? (s.whatsapp as string[]) : [];
  const F = ({ k, v, type = 'text', dir }: { k: string; v?: string; type?: string; dir?: 'ltr' }) => <label className="text-sm font-medium">{t(`a.set.${k}`)}<input name={k} type={type} step={type === 'number' ? '0.01' : undefined} defaultValue={v ?? str(k)} className={cls} dir={dir} /></label>;
  return (
    <div className="space-y-5"><h1 className="text-2xl font-bold">{t('a.nav.settings')}</h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      <Card><CardHeader><CardTitle>{t('a.set.company')}</CardTitle></CardHeader><CardBody><form action={saveSettingsAction} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="locale" value={params.locale} />
        <F k="company_name" /><F k="tagline" /><F k="email" type="email" dir="ltr" /><F k="address" /><F k="whatsapp_1" v={wa[0] ?? ''} dir="ltr" /><F k="whatsapp_2" v={wa[1] ?? ''} dir="ltr" />
        <F k="vat_number" dir="ltr" /><F k="vat_rate_percent" type="number" dir="ltr" /><F k="default_currency" dir="ltr" />
        <label className="flex items-center gap-2 pt-6 text-sm font-medium"><input type="checkbox" name="shop_sales_enabled" defaultChecked={s.shop_sales_enabled === true} />{t('a.set.shop_sales_enabled')}</label>
        <p className="text-xs text-navy-700/70 sm:col-span-2">{t('a.set.vatNote')}</p><div className="sm:col-span-2"><Button type="submit">{t('a.save')}</Button></div></form></CardBody></Card>
      <Card><CardHeader><CardTitle>{t('a.set.security')}</CardTitle></CardHeader><CardBody className="space-y-1 text-sm"><p>{t('a.set.idle', { n: process.env.NEXT_PUBLIC_IDLE_LOCK_MINUTES || '15' })}</p><p>{t('a.set.passcode', { s: process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_PASSCODE === 'true' ? t('a.set.on') : t('a.set.off') })}</p></CardBody></Card>
    </div>
  );
}
