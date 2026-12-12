'use client';
import { useFormState } from 'react-dom';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { SubmitButton } from './submit-button';
import { useI18n } from '@/lib/i18n/provider';
import { updateCustomerAction, type CState } from '@/app/[locale]/admin/customers/actions';

export function CustomerForm({ c }: { c: { id: string; full_name: string; phone: string | null; cpr: string | null; address: string | null; email: string | null; notes: string | null } }) {
  const { t, locale } = useI18n();
  const [s, a] = useFormState<CState, FormData>(updateCustomerAction, {});
  return (
    <form action={a} className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="locale" value={locale} />
      <div className="sm:col-span-2">{s.error && <Alert variant="error">{t(`a.err.${s.error}`)}</Alert>}{s.ok && <Alert variant="success">{t('a.saved')}</Alert>}</div>
      <Input name="full_name" label={t('book.f.senderName')} defaultValue={c.full_name} required /><Input name="phone" label={t('book.f.mobile')} defaultValue={c.phone ?? ''} dir="ltr" />
      <Input name="cpr" label={t('book.f.cpr')} defaultValue={c.cpr ?? ''} dir="ltr" /><Input name="email" type="email" label={t('book.f.email')} defaultValue={c.email ?? ''} dir="ltr" />
      <div className="sm:col-span-2"><Input name="address" label={t('book.f.address')} defaultValue={c.address ?? ''} /></div>
      <div className="sm:col-span-2"><Input name="notes" label={t('a.conv.notes')} defaultValue={c.notes ?? ''} /></div>
      <div><SubmitButton>{t('a.save')}</SubmitButton></div></form>
  );
}
