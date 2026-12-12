import type { Metadata } from 'next';
import { Landmark } from 'lucide-react';
import { PageHeader } from '@/components/public/page-header';
import { PaymentProofForm } from '@/components/public/payment-proof-form';
import { CopyButton } from '@/components/ui/copy-button';
import { Alert } from '@/components/ui/alert';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { getBankAccounts } from '@/lib/data/public';
import { company } from '@/config/company';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/payment', 'nav.payment', 'payment.subtitle');

export default async function PaymentPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale);
  const accounts = await getBankAccounts();
  const Row = ({ label, value, copy }: { label: string; value: string; copy?: boolean }) => (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3">
      <div className="min-w-0"><dt className="text-xs uppercase tracking-wide text-navy-700/70">{label}</dt><dd className="break-all text-lg font-semibold text-navy-900" dir="ltr">{value}</dd></div>
      {copy && <CopyButton value={value} label={t('payment.copy')} copiedLabel={t('payment.copied')} />}
    </div>
  );
  return (<><PageHeader title={t('payment.title')} subtitle={t('payment.subtitle')} />
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-2">
      <section aria-labelledby="bank-h">
        <h2 id="bank-h" className="mb-4 flex items-center gap-2 text-xl font-extrabold text-navy-900"><Landmark className="h-5 w-5 text-royal-600" aria-hidden />{t('payment.bankTitle')}</h2>
        {accounts.length === 0 ? <Alert variant="error">{t('payment.noBank')}</Alert> : accounts.map((a) => (
          <Card key={a.id} className="mb-4"><CardBody>
            <dl className="divide-y divide-navy-100">
              <Row label={t('payment.accountName')} value={a.account_name.toUpperCase()} />
              <Row label={t('payment.bankName')} value={a.bank_name} />
              <Row label={t('payment.accountNumber')} value={a.account_number} copy />
              {a.iban && <Row label={t('payment.iban')} value={a.iban} copy />}
              <Row label={t('payment.vat')} value={company.vatNumber} />
            </dl>
          </CardBody></Card>
        ))}
        <p className="text-sm text-navy-700/70">{t('payment.cash')}</p>
      </section>
      <section aria-labelledby="proof-h">
        <Card><CardHeader><CardTitle><span id="proof-h" className="text-lg">{t('payment.proofTitle')}</span></CardTitle><p className="mt-1 text-sm text-navy-700/70">{t('payment.proofHelp')}</p></CardHeader>
          <CardBody><PaymentProofForm /></CardBody></Card>
      </section></div></>);
}
