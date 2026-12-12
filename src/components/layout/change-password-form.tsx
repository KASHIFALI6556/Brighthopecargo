'use client';
import { useFormState, useFormStatus } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { useI18n } from '@/lib/i18n/provider';
import { changePasswordAction, type FormState } from '@/app/[locale]/login/actions';

function Submit() { const { pending } = useFormStatus(); const { t } = useI18n(); return <Button type="submit" loading={pending} className="w-full">{t('auth.updatePassword')}</Button>; }

export function ChangePasswordForm() {
  const { t, locale } = useI18n();
  const [state, action] = useFormState<FormState, FormData>(changePasswordAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      {state.error && <Alert variant="error">{t(state.error)}</Alert>}
      <Input name="password" type="password" label={t('auth.newPassword')} hint={t('auth.passwordRules')} autoComplete="new-password" required dir="ltr" />
      <Input name="confirm" type="password" label={t('auth.confirmPassword')} autoComplete="new-password" required dir="ltr" />
      <Submit />
    </form>
  );
}
