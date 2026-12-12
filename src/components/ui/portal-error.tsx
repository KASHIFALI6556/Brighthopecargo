'use client';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { useI18n } from '@/lib/i18n/provider';

/** Error boundary body for the admin and agent portals: the sidebar/header stay, only the page area shows the error. */
export function PortalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => { console.error('[portal]', error.digest ?? '', error.message); }, [error]);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16" role="alert">
      <Alert variant="error">{t('common.somethingWrong')}</Alert>
      {error.digest && <p className="text-xs text-navy-700/60" dir="ltr">ref: {error.digest}</p>}
      <Button onClick={reset}>{t('common.tryAgain')}</Button>
    </div>
  );
}
