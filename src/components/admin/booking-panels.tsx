'use client';
import { useFormState } from 'react-dom';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmitButton } from './submit-button';
import { money } from '@/lib/admin/calc';
import { useI18n } from '@/lib/i18n/provider';
import { assignAgentAction, cancelAction, paymentAction, statusAction, type BState } from '@/app/[locale]/admin/bookings/actions';

const STATES = ['booking_confirmed', 'received_at_hub', 'processing', 'packed', 'dispatched', 'in_transit', 'arrived_at_hub', 'customs_clearance', 'out_for_delivery', 'delivered', 'on_hold'];
const hid = (id: string, locale: string) => <><input type="hidden" name="booking_id" value={id} /><input type="hidden" name="locale" value={locale} /></>;
function Msg({ s }: { s: BState }) {
  const { t } = useI18n();
  return <>{s.error && <Alert variant="error">{t(`a.err.${s.error}`)}</Alert>}{s.ok && <Alert variant="success">{t('a.saved')}</Alert>}</>;
}

export function StatusPanel({ id, boxes }: { id: string; boxes: { id: string; box_number: number; tracking_number: string }[] }) {
  const { t, locale } = useI18n();
  const [s, a] = useFormState<BState, FormData>(statusAction, {});
  return (
    <Card id="status"><CardHeader><CardTitle>{t('a.bk.updateStatus')}</CardTitle></CardHeader><CardBody>
      <form action={a} className="space-y-3">{hid(id, locale)}<Msg s={s} />
        <Select name="state" label={t('a.bk.newStatus')} defaultValue="processing">{STATES.map((x) => <option key={x} value={x}>{t(`a.state.${x}`)}</option>)}</Select>
        <Input name="note" label={t('a.bk.note')} maxLength={300} />
        {boxes.length > 1 && <fieldset className="text-sm"><legend className="mb-1 font-medium">{t('a.bk.whichBoxes')}</legend>
          <p className="mb-1 text-xs text-navy-700/70">{t('a.bk.allBoxesHint')}</p>
          {boxes.map((b) => <label key={b.id} className="me-3 inline-flex items-center gap-1"><input type="checkbox" name="box_ids" value={b.id} />#{b.box_number}</label>)}</fieldset>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_public" defaultChecked onChange={() => undefined} /> {t('a.bk.visibleToCustomer')}</label>
        <SubmitButton>{t('a.bk.saveStatus')}</SubmitButton>
      </form></CardBody></Card>
  );
}

export function AgentPanel({ id, agentId, hubId, agents, hubs }: { id: string; agentId: string | null; hubId: string; agents: { id: string; name: string }[]; hubs: { id: string; name: string }[] }) {
  const { t, locale } = useI18n();
  const [s, a] = useFormState<BState, FormData>(assignAgentAction, {});
  return (
    <Card id="agent"><CardHeader><CardTitle>{t('a.bk.assignAgent')}</CardTitle></CardHeader><CardBody>
      <form action={a} className="space-y-3">{hid(id, locale)}<Msg s={s} />
        <Select name="agent_id" label={t('a.conv.agent')} defaultValue={agentId ?? ''}><option value="">{t('a.conv.noAgent')}</option>{agents.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
        <Select name="hub_id" label={t('a.conv.hub')} defaultValue={hubId}>{hubs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
        <SubmitButton variant="secondary">{t('a.save')}</SubmitButton>
      </form></CardBody></Card>
  );
}

export function PaymentPanel({ id, balance, paid, canRefund, currency }: { id: string; balance: number; paid: number; canRefund: boolean; currency: string }) {
  const { t, locale } = useI18n();
  const [s, a] = useFormState<BState, FormData>(paymentAction, {});
  const [r, ra] = useFormState<BState, FormData>(paymentAction, {});
  const methods = ['cash', 'bank_transfer', 'online', 'other'];
  return (
    <Card id="payment"><CardHeader><CardTitle>{t('a.bk.recordPayment')}</CardTitle></CardHeader><CardBody className="space-y-5">
      <p className="text-sm">{t('a.conv.balance')}: <b dir="ltr">{money(balance, currency)}</b></p>
      <form action={a} className="space-y-3">{hid(id, locale)}<input type="hidden" name="kind" value="payment" /><Msg s={s} />
        <Input name="amount" type="number" step="0.001" min="0.001" max={balance > 0 ? balance : undefined} defaultValue={balance > 0 ? balance : undefined} label={t('a.pay.amount')} required dir="ltr" />
        <Select name="method" label={t('a.conv.method')}>{methods.map((m) => <option key={m} value={m}>{t(`a.method.${m}`)}</option>)}</Select>
        <Input name="reference" label={t('a.pay.reference')} maxLength={80} /><Input name="note" label={t('a.bk.note')} maxLength={200} />
        <SubmitButton disabled={balance <= 0}>{t('a.bk.recordPayment')}</SubmitButton>
        {s.ok && s.info?.receipt_id ? <Link className="ms-3 text-sm text-royal-700 hover:underline" href={`/${locale}/admin/receipts/${s.info.receipt_id}`}>{t('a.bk.openReceipt')}</Link> : null}
      </form>
      {canRefund && paid > 0 && (
        <form action={ra} className="space-y-3 border-t border-navy-100 pt-4">{hid(id, locale)}<input type="hidden" name="kind" value="refund" />
          <h4 className="text-sm font-semibold text-red-800">{t('a.bk.refund')}</h4><Msg s={r} />
          <Input name="amount" type="number" step="0.001" min="0.001" max={paid} label={t('a.pay.amount')} required dir="ltr" />
          <Select name="method" label={t('a.conv.method')}>{methods.map((m) => <option key={m} value={m}>{t(`a.method.${m}`)}</option>)}</Select>
          <Input name="note" label={t('a.pay.refundReason')} maxLength={200} required />
          <SubmitButton variant="danger" size="sm">{t('a.bk.refund')}</SubmitButton></form>)}
    </CardBody></Card>
  );
}

export function CancelPanel({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const [s, a] = useFormState<BState, FormData>(cancelAction, {});
  return (
    <Card id="cancel"><CardHeader><CardTitle>{t('a.bk.cancel')}</CardTitle></CardHeader><CardBody>
      <form action={a} className="space-y-3">{hid(id, locale)}<Msg s={s} />
        <Input name="reason" label={t('a.bk.cancelReason')} maxLength={200} />
        <p className="text-xs text-navy-700/70">{t('a.bk.cancelHint')}</p>
        <SubmitButton variant="danger">{t('a.bk.cancel')}</SubmitButton></form></CardBody></Card>
  );
}
