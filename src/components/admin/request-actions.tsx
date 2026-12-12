'use client';
import { useFormState } from 'react-dom';
import { useI18n } from '@/lib/i18n/provider';
import { Alert } from '@/components/ui/alert';
import { SubmitButton } from './submit-button';
import { setStatusAction, type ActState } from '@/app/[locale]/admin/requests/actions';

/** Mark contacted / reject (with a reason) / mark spam. */
export function RequestStatusForms({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const [s1, a1] = useFormState<ActState, FormData>(setStatusAction, {});
  const [s2, a2] = useFormState<ActState, FormData>(setStatusAction, {});
  return (
    <div className="space-y-4">
      {(s1.error || s2.error) && <Alert variant="error">{t(`a.err.${s1.error ?? s2.error}`)}</Alert>}
      {(s1.ok || s2.ok) && <Alert variant="success">{t('a.saved')}</Alert>}
      <form action={a1}><input type="hidden" name="id" value={id} /><input type="hidden" name="locale" value={locale} /><input type="hidden" name="status" value="contacted" />
        <SubmitButton variant="secondary" size="sm">{t('a.req.markContacted')}</SubmitButton></form>
      <form action={a2} id="reject" className="space-y-2"><input type="hidden" name="id" value={id} /><input type="hidden" name="locale" value={locale} />
        <label className="block text-sm font-medium" htmlFor="reason">{t('a.req.rejectReason')}</label>
        <textarea id="reason" name="reason" rows={2} className="w-full rounded-lg border border-navy-100 p-2 text-sm" />
        <div className="flex gap-2">
          <SubmitButton variant="danger" size="sm" name="status" value="rejected">{t('a.req.reject')}</SubmitButton>
          <SubmitButton variant="ghost" size="sm" name="status" value="spam">{t('a.req.spam')}</SubmitButton></div></form>
    </div>
  );
}
