'use client';
import { useMemo, useState } from 'react';
import { useFormState } from 'react-dom';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmitButton } from './submit-button';
import { calcReceipt, money } from '@/lib/admin/calc';
import { useI18n } from '@/lib/i18n/provider';
import { editBookingAction, type BState } from '@/app/[locale]/admin/bookings/actions';
import type { BookingDoc } from '@/lib/admin/booking-doc';

export function EditBookingForm({ b }: { b: BookingDoc }) {
  const { t, locale } = useI18n();
  const [s, a] = useFormState<BState, FormData>(editBookingAction, {});
  const [v, setV] = useState({ w: String(b.weight), rate: String(b.rate), ins: String(b.insurance), pack: String(b.packing), add: String(b.additional), disc: String(b.discount), vat: String(b.vatPercent) });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  const c = useMemo(() => calcReceipt({ weightKg: Number(v.w), ratePerKg: Number(v.rate), insurance: Number(v.ins), packing: Number(v.pack), additional: Number(v.add), discount: Number(v.disc), vatPercent: Number(v.vat), paid: b.paid }), [v, b.paid]);
  const bad = !!c.error || c.grand < b.paid - 0.0005;
  const f = (name: string, label: string, def: string | null, extra: Record<string, unknown> = {}) => <Input name={name} label={label} defaultValue={def ?? ''} {...extra} />;
  return (
    <form action={a} className="space-y-5">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={b.id} />
      {s.error && <Alert variant="error">{t(`a.err.${s.error}`)}</Alert>}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardHeader><CardTitle>{t('book.receiver')}</CardTitle></CardHeader><CardBody className="grid gap-4 sm:grid-cols-2">
          {f('receiver_name', t('book.f.receiverName'), b.receiver.name)}{f('receiver_phone', t('book.f.mobile'), b.receiver.phone, { dir: 'ltr' })}
          {f('receiver_city', t('book.f.city'), b.receiver.city)}{f('receiver_village', t('book.f.village'), b.receiver.village)}{f('receiver_district', t('book.f.district'), b.receiver.district)}
          {f('receiver_police_station', t('book.f.policeStation'), b.receiver.police)}{f('receiver_landmark', t('book.f.landmark'), b.receiver.landmark)}{f('estimated_delivery_date', t('a.conv.eta'), b.eta, { type: 'date', dir: 'ltr' })}
          <div className="sm:col-span-2">{f('receiver_address', t('book.f.address'), b.receiver.address)}</div>
          <div className="sm:col-span-2">{f('special_instructions', t('book.f.instructions'), b.instructions)}</div>
          <div className="sm:col-span-2">{f('notes', t('a.conv.notes'), b.notes)}</div></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.bk.charges')}</CardTitle></CardHeader><CardBody className="space-y-3">
          <Input name="total_weight_kg" type="number" step="0.001" min="0.001" label={t('a.conv.weight')} value={v.w} onChange={set('w')} dir="ltr" />
          <Input name="rate_per_kg" type="number" step="0.001" min="0" label={t('a.conv.rate')} value={v.rate} onChange={set('rate')} dir="ltr" />
          <Input name="insurance" type="number" step="0.001" min="0" label={t('a.conv.insurance')} value={v.ins} onChange={set('ins')} dir="ltr" />
          <Input name="packing" type="number" step="0.001" min="0" label={t('a.conv.packing')} value={v.pack} onChange={set('pack')} dir="ltr" />
          <Input name="additional_charges" type="number" step="0.001" min="0" label={t('a.conv.additional')} value={v.add} onChange={set('add')} dir="ltr" />
          <Input name="discount" type="number" step="0.001" min="0" label={t('a.conv.discount')} value={v.disc} onChange={set('disc')} dir="ltr" />
          <Input name="vat_percent" type="number" step="0.01" min="0" max="100" label={t('a.conv.vat')} value={v.vat} onChange={set('vat')} dir="ltr" />
          <div className="rounded-lg bg-sky-50 p-3 text-sm"><div className="flex justify-between font-bold"><span>{t('a.conv.grand')}</span><span dir="ltr">{money(c.grand)}</span></div>
            <div className="flex justify-between"><span>{t('a.conv.paid')}</span><span dir="ltr">{money(b.paid)}</span></div>
            <div className="flex justify-between"><span>{t('a.conv.balance')}</span><span dir="ltr">{money(c.balance)}</span></div>
            {bad && <p className="mt-1 text-xs text-red-600">{c.error ? t('a.err.discount_exceeds_total') : t('a.err.total_below_paid')}</p>}</div>
        </CardBody></Card>
      </div>
      <SubmitButton size="lg" disabled={bad}>{t('a.save')}</SubmitButton>
    </form>
  );
}
