import { Card, CardBody } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { Logo } from '@/components/layout/logo';
import { ChangePasswordForm } from '@/components/layout/change-password-form';
import { getT } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

export default async function Page({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale);
  return (
    <main className="flex min-h-screen items-center justify-center bg-sky-50 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center"><Logo /></div>
        <Card><CardBody className="space-y-4">
          <h1 className="text-lg font-semibold">{t('auth.changeTitle')}</h1>
          <Alert variant="info">{t("auth.changeRequired")}</Alert>
          <ChangePasswordForm />
        </CardBody></Card>
      </div>
    </main>
  );
}
