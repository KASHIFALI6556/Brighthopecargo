'use client';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { useI18n } from '@/lib/i18n/provider';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <main className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 p-8">
      <Alert variant="error">{t('common.somethingWrong')}</Alert>
      <Button onClick={reset}>{t('common.tryAgain')}</Button>
    </main>
  );
}
