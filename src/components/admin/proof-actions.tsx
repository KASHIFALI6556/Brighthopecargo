'use client';
import { useFormState } from 'react-dom';
import { Alert } from '@/components/ui/alert';
import { SubmitButton } from './submit-button';
import { useI18n } from '@/lib/i18n/provider';
import { rejectProofAction, verifyProofAction, type PState } from '@/app/[locale]/admin/payments/actions';

export function ProofActions({ id, amount, suggestedSno }: { id: string; amount: number; suggestedSno: string }) {
  const { t, locale } = useI18n();
  const [v, va] = useFormState<PState, FormData>(verifyProofAction, {});
  const [r, ra] = useFormState<PState, FormData>(rejectProofAction, {});
  const inp = 'h-8 rounded border border-navy-100 px-2 text-xs';
  return (
    <div className="min-w-[17rem] space-y-2">
      {(v.error || r.error) && <Alert variant="error">{t(`a.err.${v.error ?? r.error}`)}</Alert>}
      <form action={va} className="flex flex-wrap items-center gap-1.5"><input type="hidden" name="id" value={id} /><input type="hidden" name="locale" value={locale} />
        <input name="sno" defaultValue={suggestedSno} placeholder={t('a.pf.sno')} className={`${inp} w-28`} dir="ltr" aria-label={t('a.pf.sno')} />
        <input name="amount" type="number" step="0.001" min="0.001" defaultValue={amount} className={`${inp} w-24`} dir="ltr" aria-label={t('a.pay.amount')} />
        <SubmitButton size="sm">{t('a.pf.verify')}</SubmitButton></form>
      <form action={ra} className="flex items-center gap-1.5"><input type="hidden" name="id" value={id} /><input type="hidden" name="locale" value={locale} />
        <input name="note" placeholder={t('a.pf.rejectNote')} className={`${inp} w-40`} />
        <SubmitButton size="sm" variant="danger">{t('a.pf.reject')}</SubmitButton></form>
    </div>
  );
}
