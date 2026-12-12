'use client';
import { useMemo, useState } from 'react';
import { useFormState } from 'react-dom';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmitButton } from './submit-button';
import { calcReceipt, money } from '@/lib/admin/calc';
import { useI18n } from '@/lib/i18n/provider';
import { convertAction, type ActState } from '@/app/[locale]/admin/requests/actions';

export interface ConvertProps {
  requestId: string; boxes: number; weight: number; vatDefault: number; estDefault?: string;
  hubs: { id: string; name: string }[]; defaultHub: string | null; defaultAgent?: string | null; agents: { id: string; name: string }[];
}
const n = (s: string) => (s === '' ? 0 : Number(s));

export function ConvertForm(p: ConvertProps) {
  const { t, locale } = useI18n();
  const [state, action] = useFormState<ActState, FormData>(convertAction, {});
  const [v, setV] = useState({ boxes: String(p.boxes), weight: String(p.weight), rate: '', insurance: '', packing: '', additional: '', discount: '', vat: String(p.vatDefault), paid: '' });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  const c = useMemo(() => calcReceipt({ weightKg: n(v.weight), ratePerKg: n(v.rate), insurance: n(v.insurance), packing: n(v.packing), additional: n(v.additional), discount: n(v.discount), vatPercent: n(v.vat), paid: n(v.paid) }), [v]);

  if (state.ok && state.result) {
    const r = state.result as Record<string, string | number>;
    return (
      <Card><CardBody className="space-y-4">
        <div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 className="h-6 w-6" /><h2 className="text-lg font-bold">{t('a.conv.done')}</h2></div>
        <dl className="grid gap-3 sm:grid-cols-2">
          {([['a.conv.sno', r.sno], ['a.conv.tracking', r.tracking_number], ['a.conv.receiptNo', r.receipt_number], ['a.conv.total', money(Number(r.total))], ['a.conv.paid', money(Number(r.amount_paid))], ['a.conv.balance', money(Number(r.balance))]] as [string, string][]).map(([k, val]) => (
            <div key={k}><dt className="text-xs uppercase text-navy-700/70">{t(k)}</dt><dd className="font-semibold" dir="ltr" data-testid={k}>{val}</dd></div>))}
        </dl>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href={`/${locale}/admin/bookings/${r.booking_id}`} className="rounded-lg bg-royal-600 px-4 py-2 font-medium text-white hover:bg-royal-700">{t('a.conv.openBooking')}</Link>
          <Link href={`/${locale}/admin/requests`} className="rounded-lg bg-sky-100 px-4 py-2 font-medium text-navy-800">{t('admin.requests.back')}</Link>
        </div>
      </CardBody></Card>
    );
  }

  const row = (k: string, val: number, strong = false) => (
    <div className={`flex justify-between py-1.5 ${strong ? 'border-t border-navy-100 pt-3 text-base font-bold' : 'text-sm'}`}><span>{t(k)}</span><span dir="ltr" data-testid={k}>{money(val)}</span></div>);
  return (
    <form action={action} className="grid gap-5 lg:grid-cols-3">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="request_id" value={p.requestId} />
      <div className="space-y-5 lg:col-span-2">
        {state.error && <Alert variant="error">{t(`a.err.${state.error}`)}</Alert>}
        <Card><CardHeader><CardTitle>{t('a.conv.charges')}</CardTitle></CardHeader><CardBody className="grid gap-4 sm:grid-cols-2">
          <Input name="box_count" type="number" min={1} max={500} step={1} label={t('a.conv.boxes')} value={v.boxes} onChange={set('boxes')} required dir="ltr" />
          <Input name="total_weight_kg" type="number" min={0.001} step="0.001" label={t('a.conv.weight')} value={v.weight} onChange={set('weight')} required dir="ltr" />
          <Input name="rate_per_kg" type="number" min={0} step="0.001" label={t('a.conv.rate')} value={v.rate} onChange={set('rate')} required dir="ltr" />
          <Input name="insurance" type="number" min={0} step="0.001" label={t('a.conv.insurance')} value={v.insurance} onChange={set('insurance')} dir="ltr" />
          <Input name="packing" type="number" min={0} step="0.001" label={t('a.conv.packing')} value={v.packing} onChange={set('packing')} dir="ltr" />
          <Input name="additional_charges" type="number" min={0} step="0.001" label={t('a.conv.additional')} value={v.additional} onChange={set('additional')} dir="ltr" />
          <Input name="discount" type="number" min={0} step="0.001" label={t('a.conv.discount')} value={v.discount} onChange={set('discount')} dir="ltr" />
          <Input name="vat_percent" type="number" min={0} max={100} step="0.01" label={t('a.conv.vat')} value={v.vat} onChange={set('vat')} dir="ltr" />
        </CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.conv.paymentAndAssign')}</CardTitle></CardHeader><CardBody className="grid gap-4 sm:grid-cols-2">
          <Input name="amount_received" type="number" min={0} step="0.001" label={t('a.conv.received')} value={v.paid} onChange={set('paid')} dir="ltr" />
          <Select name="payment_method" label={t('a.conv.method')} defaultValue="cash">
            {['cash', 'bank_transfer', 'online', 'other'].map((m) => <option key={m} value={m}>{t(`a.method.${m}`)}</option>)}</Select>
          <Select name="hub_id" label={t('a.conv.hub')} defaultValue={p.defaultHub ?? ''}>
            {p.hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>
          <Select name="agent_id" label={t('a.conv.agent')} defaultValue={p.defaultAgent ?? ''}><option value="">{t('a.conv.noAgent')}</option>
            {p.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
          <Input name="estimated_delivery_date" type="date" label={t('a.conv.eta')} defaultValue={p.estDefault} dir="ltr" />
          <div className="sm:col-span-2"><label htmlFor="notes" className="mb-1.5 block text-sm font-medium">{t('a.conv.notes')}</label>
            <textarea id="notes" name="notes" rows={2} className="w-full rounded-lg border border-navy-100 p-2 text-sm" /></div>
        </CardBody></Card>
      </div>
      <div className="lg:col-span-1"><Card className="sticky top-4"><CardHeader><CardTitle>{t('a.conv.summary')}</CardTitle></CardHeader><CardBody>
        {row('a.conv.base', c.base)}{row('a.conv.insurance', n(v.insurance))}{row('a.conv.packing', n(v.packing))}
        {row('a.conv.subtotal', c.subtotal)}{row('a.conv.additional', n(v.additional))}{row('a.conv.discount', -n(v.discount))}
        {row('a.conv.vatAmount', c.vat)}{row('a.conv.grand', c.grand, true)}{row('a.conv.paid', c.paid)}{row('a.conv.balance', c.balance, true)}
        {c.error && <p className="mt-2 text-xs text-red-600">{t('a.err.discount_exceeds_total')}</p>}
        {n(v.paid) > c.grand + 0.0005 && <p className="mt-2 text-xs text-red-600">{t('a.err.overpayment')}</p>}
        <SubmitButton className="mt-4 w-full" size="lg" disabled={!!c.error || n(v.paid) > c.grand + 0.0005 || n(v.rate) <= 0}>{t('a.conv.submit')}</SubmitButton>
        <p className="mt-2 text-xs text-navy-700/70">{t('a.conv.autoNote')}</p>
      </CardBody></Card></div>
    </form>
  );
}
