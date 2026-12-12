'use client';
import { useFormState } from 'react-dom';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmitButton } from './submit-button';
import { useI18n } from '@/lib/i18n/provider';
import { editRequestAction, type ActState } from '@/app/[locale]/admin/requests/actions';

type R = Record<string, string | number | null>;
export function EditRequestForm({ r }: { r: R }) {
  const { t, locale } = useI18n();
  const [state, action] = useFormState<ActState, FormData>(editRequestAction, {});
  const f = (name: string, label: string, type = 'text', extra: Record<string, unknown> = {}) =>
    <Input name={name} label={label} type={type} defaultValue={(r[name] ?? '') as string} dir={type === 'text' && !/name|address|landmark|city|village|district|station|instructions/.test(name) ? 'ltr' : undefined} {...extra} />;
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={r.id as string} />
      {state.error && <Alert variant="error">{t(`a.err.${state.error}`)}</Alert>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>{t('book.sender')}</CardTitle></CardHeader><CardBody className="grid gap-4 sm:grid-cols-2">
          {f('sender_name', t('book.f.senderName'))}{f('sender_phone', t('book.f.mobile'))}{f('sender_cpr', t('book.f.cpr'))}{f('sender_email', t('book.f.email'), 'email')}
          <div className="sm:col-span-2">{f('sender_address', t('book.f.address'))}</div></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('book.receiver')}</CardTitle></CardHeader><CardBody className="grid gap-4 sm:grid-cols-2">
          {f('receiver_name', t('book.f.receiverName'))}{f('receiver_phone', t('book.f.mobile'))}{f('receiver_city', t('book.f.city'))}{f('receiver_village', t('book.f.village'))}
          {f('receiver_district', t('book.f.district'))}{f('receiver_police_station', t('book.f.policeStation'))}{f('receiver_landmark', t('book.f.landmark'))}
          <div className="sm:col-span-2">{f('receiver_address', t('book.f.address'))}</div></CardBody></Card>
        <Card className="lg:col-span-2"><CardHeader><CardTitle>{t('book.shipment')}</CardTitle></CardHeader><CardBody className="grid gap-4 sm:grid-cols-4">
          {f('box_count', t('book.f.boxes'), 'number', { min: 1, max: 500 })}{f('total_weight_kg', t('book.f.weight'), 'number', { min: 0.001, step: '0.001' })}
          <div className="sm:col-span-2">{f('special_instructions', t('book.f.instructions'))}</div>
          <div className="sm:col-span-4">{f('admin_note', t('a.req.adminNote'))}</div></CardBody></Card>
      </div>
      <SubmitButton size="lg">{t('a.save')}</SubmitButton>
    </form>
  );
}
