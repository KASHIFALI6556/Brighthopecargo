'use client';
import { useFormState } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmitButton } from '@/components/admin/submit-button';
import { useI18n } from '@/lib/i18n/provider';
import { collectionAction, deliveryAction, fieldBookingAction, messageAction, noteAction, profileAction, statusAction, type AState } from '@/app/[locale]/agent/actions';

const hid = (id: string | null, locale: string) => <>{id && <input type="hidden" name="booking_id" value={id} />}<input type="hidden" name="locale" value={locale} /></>;
function Msg({ s, okText }: { s: AState; okText?: string }) {
  const { t } = useI18n();
  return <>{s.error && <Alert variant="error">{t(`a.err.${s.error}`)}</Alert>}{s.ok && <Alert variant="success">{okText ?? t('a.saved')}{s.ref ? ` — ${s.ref}` : ''}</Alert>}</>;
}
const sel = 'a.agp.state.';
export const AGENT_STATES = ['received_at_hub', 'processing', 'packed', 'dispatched', 'in_transit', 'arrived_at_hub', 'customs_clearance', 'out_for_delivery', 'on_hold'];

export function StatusPanel({ id, boxes }: { id: string; boxes: { id: string; box_number: number }[] }) {
  const { t, locale } = useI18n(); const [s, a] = useFormState<AState, FormData>(statusAction, {});
  return (
    <Card id="status"><CardHeader><CardTitle>{t('a.bk.updateStatus')}</CardTitle></CardHeader><CardBody>
      <form action={a} className="space-y-3">{hid(id, locale)}<Msg s={s} />
        <Select name="state" label={t('a.bk.newStatus')} defaultValue="received_at_hub">{AGENT_STATES.map((x) => <option key={x} value={x}>{t(`${sel}${x}`)}</option>)}</Select>
        <Input name="note" label={t('a.bk.note')} maxLength={300} hint={t('a.agp.noteVisible')} />
        <Input name="photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" label={t('a.agp.photoOptional')} />
        {boxes.length > 1 && <fieldset className="text-sm"><legend className="mb-1 font-medium">{t('a.bk.whichBoxes')}</legend><p className="mb-1 text-xs text-navy-700/70">{t('a.bk.allBoxesHint')}</p>
          {boxes.map((b) => <label key={b.id} className="me-3 inline-flex items-center gap-1"><input type="checkbox" name="box_ids" value={b.id} />#{b.box_number}</label>)}</fieldset>}
        <SubmitButton>{t('a.bk.saveStatus')}</SubmitButton>
      </form></CardBody></Card>
  );
}

const CATS = ['shipment_received', 'packaging_issue', 'address_issue', 'delay', 'customer_unavailable', 'customs_issue', 'other'];
export function NotePanel({ id }: { id: string }) {
  const { t, locale } = useI18n(); const [s, a] = useFormState<AState, FormData>(noteAction, {});
  return (
    <Card><CardHeader><CardTitle>{t('a.agp.addNote')}</CardTitle></CardHeader><CardBody>
      <form action={a} className="space-y-3">{hid(id, locale)}<Msg s={s} />
        <Select name="category" label={t('a.agp.category')}>{CATS.map((x) => <option key={x} value={x}>{t(`a.agp.cat.${x}`)}</option>)}</Select>
        <Textarea name="note" label={t('a.agp.note')} rows={3} required minLength={2} maxLength={1000} />
        <SubmitButton>{t('a.agp.saveNote')}</SubmitButton>
      </form></CardBody></Card>
  );
}

const METHODS = ['cash', 'bank_transfer', 'online', 'cheque', 'card', 'other'];
export function CollectionPanel({ id, balance }: { id: string; balance: number }) {
  const { t, locale } = useI18n(); const [s, a] = useFormState<AState, FormData>(collectionAction, {});
  return (
    <Card><CardHeader><CardTitle>{t('a.agp.recordPayment')}</CardTitle></CardHeader><CardBody>
      <form action={a} className="space-y-3">{hid(id, locale)}<Msg s={s} okText={t('a.agp.collectionSaved')} />
        <p className="text-xs text-navy-700/70">{t('a.agp.pendingVerifyHint')}</p>
        <Input name="amount" type="number" step="0.001" min="0.001" max={balance > 0 ? balance : undefined} label={t('a.agp.amount')} required dir="ltr" />
        <Select name="method" label={t('a.agp.method')}>{METHODS.map((x) => <option key={x} value={x}>{t(`a.method.${x}`)}</option>)}</Select>
        <Input name="reference" label={t('a.agp.txRef')} maxLength={100} dir="ltr" />
        <Input name="note" label={t('a.agp.notes')} maxLength={300} />
        <SubmitButton>{t('a.agp.saveCollection')}</SubmitButton>
      </form></CardBody></Card>
  );
}

function SignaturePad({ name }: { name: string }) {
  const { t } = useI18n();
  const ref = useRef<HTMLCanvasElement>(null); const hidden = useRef<HTMLInputElement>(null); const drawing = useRef(false);
  useEffect(() => {
    const c = ref.current; if (!c) return; const ctx = c.getContext('2d'); if (!ctx) return;
    ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#0f2a5c';
    const pos = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * (c.width / r.width), (e.clientY - r.top) * (c.height / r.height)] as const; };
    const down = (e: PointerEvent) => { drawing.current = true; c.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); };
    const move = (e: PointerEvent) => { if (!drawing.current) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); };
    const up = () => { if (!drawing.current) return; drawing.current = false; if (hidden.current) hidden.current.value = c.toDataURL('image/png'); };
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); };
  }, []);
  const clear = () => { const c = ref.current; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height); if (hidden.current) hidden.current.value = ''; };
  return (
    <div className="space-y-1.5"><p className="text-sm font-medium text-navy-800">{t('a.agp.signature')}</p>
      <canvas ref={ref} width={600} height={220} className="w-full touch-none rounded-lg border border-dashed border-navy-200 bg-white" aria-label={t('a.agp.signature')} />
      <input ref={hidden} type="hidden" name={name} /><button type="button" onClick={clear} className="text-xs text-royal-700 hover:underline">{t('a.agp.clearSignature')}</button></div>
  );
}

export function DeliveryForm({ id, receiver, phone }: { id: string; receiver: string | null; phone: string | null }) {
  const { t, locale } = useI18n(); const [s, a] = useFormState<AState, FormData>(deliveryAction, {});
  const [now] = useState(() => { const d = new Date(Date.now() + 3 * 3600_000); return d.toISOString().slice(0, 16); });   // Bahrain wall clock
  return (
    <form action={a} className="space-y-3">{hid(id, locale)}<Msg s={s} okText={t('a.agp.deliverySaved')} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="receiver_name" label={t('a.agp.receivedBy')} defaultValue={receiver ?? ''} required minLength={2} />
        <Input name="receiver_phone" label={t('a.agp.receiverPhone')} defaultValue={phone ?? ''} dir="ltr" />
        <Input name="delivered_at" type="datetime-local" label={t('a.agp.deliveredAt')} defaultValue={now} max={now} required dir="ltr" />
        <Input name="photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" label={t('a.agp.deliveryPhoto')} />
      </div>
      <Textarea name="remarks" label={t('a.agp.remarks')} rows={2} maxLength={500} />
      <SignaturePad name="signature" />
      <SubmitButton>{t('a.agp.markDelivered')}</SubmitButton>
    </form>
  );
}

export function FieldBookingForm({ hubs, countries, modes }: { hubs: { id: string; name: string }[]; countries: { code: string; name: string }[]; modes: { code: string; name: string }[] }) {
  const { t, locale } = useI18n(); const [s, a] = useFormState<AState, FormData>(fieldBookingAction, {});
  const sec = 'rounded-xl border border-navy-100 bg-white p-5 space-y-3';
  return (
    <form action={a} className="space-y-5">{hid(null, locale)}<Msg s={s} okText={t('a.agp.fieldSubmitted')} />
      {hubs.length > 1 && <Select name="hub_id" label={t('a.agp.hub')} required>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={sec}><h3 className="font-semibold">{t('book.sender')}</h3>
          <Input name="sender_name" label={t('book.f.senderName')} required minLength={2} /><Input name="sender_phone" label={t('book.f.mobile')} required dir="ltr" />
          <Input name="sender_cpr" label={t('book.f.cpr')} dir="ltr" maxLength={20} /><Textarea name="sender_address" label={t('book.f.address')} rows={2} /></section>
        <section className={sec}><h3 className="font-semibold">{t('book.receiver')}</h3>
          <Input name="receiver_name" label={t('book.f.receiverName')} required minLength={2} /><Input name="receiver_phone" label={t('book.f.mobile')} required dir="ltr" />
          <Textarea name="receiver_address" label={t('book.f.address')} rows={2} /></section>
      </div>
      <section className={sec}><h3 className="font-semibold">{t('book.shipment')}</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <Select name="country" label={t('a.bk.col.destination')} required>{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</Select>
          <Input name="city" label={t('book.f.city')} required />
          <Select name="shipping_mode" label={t('a.agp.shippingMode')} required>{modes.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</Select>
          <Input name="boxes" type="number" min="1" max="500" step="1" label={t('a.agp.col.boxes')} required dir="ltr" />
          <Input name="weight_kg" type="number" min="0.1" max="5000" step="0.001" label={t('a.agp.col.weight')} required dir="ltr" />
        </div>
        <Textarea name="items" label={t('a.agp.items')} rows={4} /><p className="-mt-2 text-xs text-navy-700/70">{t('a.agp.itemsHint')}</p>
        <Textarea name="notes" label={t('a.agp.notes')} rows={2} maxLength={1000} />
        <Input name="photos" type="file" multiple accept="image/jpeg,image/png,image/webp" capture="environment" label={t('a.agp.photosOptional')} />
      </section>
      <SubmitButton size="lg">{t('a.agp.submitForApproval')}</SubmitButton>
    </form>
  );
}

export function MessageForm({ bookingId }: { bookingId?: string }) {
  const { t, locale } = useI18n(); const [s, a] = useFormState<AState, FormData>(messageAction, {});
  return (
    <form action={a} className="space-y-3">{hid(bookingId ?? null, locale)}<Msg s={s} okText={t('a.agp.sent')} />
      <Input name="subject" label={t('a.agp.subject')} maxLength={120} /><Textarea name="body" label={t('a.agp.message')} rows={3} required maxLength={2000} />
      <SubmitButton>{t('a.agp.send')}</SubmitButton></form>
  );
}

export function ProfileForm({ name, phone, address }: { name: string; phone: string; address: string }) {
  const { t, locale } = useI18n(); const [s, a] = useFormState<AState, FormData>(profileAction, {});
  return (
    <form action={a} className="space-y-3">{hid(null, locale)}<Msg s={s} />
      <Input name="full_name" label={t('a.agp.fullName')} defaultValue={name} required minLength={2} maxLength={100} />
      <Input name="phone" label={t('a.agp.mobile')} defaultValue={phone} dir="ltr" />
      <Textarea name="address" label={t('a.agp.address')} defaultValue={address} rows={2} maxLength={300} />
      <Input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" label={t('a.agp.photo')} />
      <SubmitButton>{t('a.save')}</SubmitButton></form>
  );
}
