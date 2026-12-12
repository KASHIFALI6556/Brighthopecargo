'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Alert } from '@/components/ui/alert';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { useCart } from '@/lib/cart/provider';
import { toSubmitItems, type CartLine } from '@/lib/cart/cart';
import { useI18n } from '@/lib/i18n/provider';
import { formatDateTime, pick } from '@/lib/i18n/localized';
import { bookingSchema, fieldErrors } from '@/lib/validation/public';
import { company, waLink } from '@/config/company';
import type { BookingDestination, Option } from '@/lib/data/public';

const SENDER_COUNTRIES = ['BH', 'SA', 'AE', 'KW', 'QA', 'OM'];
const empty = {
  sName: '', sPhone: '', sCpr: '', sAddress: '', sCountry: 'BH', sEmail: '',
  rName: '', rPhone: '', rAddress: '', rCity: '', rVillage: '', rDistrict: '', rLandmark: '', rPolice: '',
  dest: '', cityId: '', cityText: '', boxes: '', weight: '', boxSize: '', mode: '', instr: '', hp_check: '',
};
type F = typeof empty;
const KEY = 'bhc_idem_booking';

export function BookingForm({ destinations, boxSizes, modes }: { destinations: BookingDestination[]; boxSizes: Option[]; modes: Option[] }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  const [f, setF] = useState<F>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverMsg, setServerMsg] = useState('');
  const [done, setDone] = useState<{ reference: string; createdAt: string; duplicate: boolean } | null>(null);
  const idem = useRef('');
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { idem.current = sessionStorage.getItem(KEY) || ''; } catch { /* ignore */ }
    if (!idem.current) { idem.current = crypto.randomUUID(); try { sessionStorage.setItem(KEY, idem.current); } catch { /* ignore */ } }
  }, []);

  const countryName = (code: string, loc: string) => new Intl.DisplayNames([loc], { type: 'region' }).of(code) ?? code;
  const dest = destinations.find((d) => d.code === f.dest);
  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setF((p) => ({ ...p, [k]: e.target.value })); setErrors((p) => { const n = { ...p }; delete n[map[k]]; return n; });
  };
  const map: Record<keyof F, string> = {
    sName: 'sender.name', sPhone: 'sender.phone', sCpr: 'sender.cpr', sAddress: 'sender.address', sCountry: 'sender.country', sEmail: 'sender.email',
    rName: 'receiver.name', rPhone: 'receiver.phone', rAddress: 'receiver.address', rCity: 'receiver.city', rVillage: 'receiver.village',
    rDistrict: 'receiver.district', rLandmark: 'receiver.landmark', rPolice: 'receiver.police_station',
    dest: 'shipment.destination_code', cityId: 'shipment.destination_city_id', cityText: 'shipment.destination_city_id', boxes: 'shipment.box_count',
    weight: 'shipment.total_weight_kg', boxSize: 'shipment.box_size', mode: 'shipping_mode', instr: 'shipment.special_instructions', hp_check: 'hp_check',
  };
  map.mode = 'shipment.shipping_mode';
  const E = (k: keyof F) => (errors[map[k]] ? t(errors[map[k]]) : undefined);

  const payload = useMemo(() => ({
    idempotency_key: idem.current, language: locale, hp_check: f.hp_check,
    sender: { name: f.sName, phone: f.sPhone, cpr: f.sCpr, address: f.sAddress, country: countryName(f.sCountry, 'en'), email: f.sEmail },
    receiver: { name: f.rName, phone: f.rPhone, address: f.rAddress, city: f.rCity, district: f.rDistrict, village: f.rVillage, landmark: f.rLandmark, police_station: f.rPolice },
    shipment: { destination_code: f.dest, destination_city_id: f.cityId === 'other' ? '' : f.cityId, destination_city_text: f.cityId === 'other' ? f.cityText : '',
      box_count: f.boxes, total_weight_kg: f.weight, box_size: f.boxSize, shipping_mode: f.mode, special_instructions: f.instr },
    items: toSubmitItems(cart.lines),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [f, cart.lines, locale]);

  function focusFirstError() {
    requestAnimationFrame(() => (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus());
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;                                   // duplicate-click guard (server also de-duplicates by key)
    setServerMsg('');
    const parsed = bookingSchema.safeParse({ ...payload, idempotency_key: idem.current });
    if (!parsed.success) { setErrors(fieldErrors(parsed.error)); focusFirstError(); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/booking-requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDone({ reference: data.reference ?? '—', createdAt: data.createdAt ?? new Date().toISOString(), duplicate: !!data.duplicate });
        cart.clear(); try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
        topRef.current?.scrollIntoView({ behavior: 'smooth' });
      } else if (res.status === 422 && data.errors) { setErrors(data.errors); focusFirstError(); }
      else if (res.status === 429) setServerMsg('book.rateLimited');
      else if (data.error === 'invalid_selection') setServerMsg('book.invalidSelection');
      else setServerMsg('book.serverError');
    } catch { setServerMsg('book.serverError'); }
    finally { setBusy(false); }
  }

  if (done) {
    const waText = t('book.waText', { ref: done.reference });
    return (
      <div ref={topRef}><Card><CardBody className="space-y-5 py-8 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" aria-hidden />
        <div role="status" className="space-y-1">
          <h2 className="text-2xl font-bold text-navy-900">{t('book.sentTitle')}</h2>
          <p className="text-navy-800">{t('book.sentMessage')}</p><p className="text-navy-800">{t('book.sentContact')}</p>
          {done.duplicate && <p className="text-sm text-navy-700/70">{t('book.duplicateNote')}</p>}
        </div>
        <div className="mx-auto max-w-sm space-y-2 rounded-xl bg-sky-50 p-4" dir="ltr">
          <p className="text-xs uppercase tracking-wide text-navy-700/70">{t('book.refNo')}</p>
          <p className="break-all text-2xl font-extrabold tracking-wide text-royal-700" data-testid="reference">{done.reference}</p>
          <p className="text-sm text-navy-800">{t('book.date')}: {formatDateTime(done.createdAt, locale)}</p>
          <CopyButton value={done.reference} label={t('payment.copy')} copiedLabel={t('payment.copied')} />
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {company.whatsapp.map((n, i) => (
            <a key={n.e164} href={waLink(i as 0 | 1, waText)} target="_blank" rel="noopener noreferrer" dir="ltr"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#25D366] px-5 font-semibold text-white hover:bg-[#1ebe5a]">{t('book.whatsapp')} · {t('whatsapp.cs', { n: i + 1 })}</a>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-3 text-sm">
          <Link href={`/${locale}/track?q=${encodeURIComponent(done.reference)}`} className="font-medium text-royal-700 hover:underline">{t('book.trackIt')}</Link>
          <button type="button" className="font-medium text-royal-700 hover:underline" onClick={() => { setDone(null); setF(empty); idem.current = crypto.randomUUID(); try { sessionStorage.setItem(KEY, idem.current); } catch { /* ignore */ } }}>{t('book.newBooking')}</button>
        </div>
      </CardBody></Card></div>
    );
  }

  const cargo = cart.lines.filter((l) => l.type === 'cargo' || l.type === 'custom');
  const products = cart.lines.filter((l) => l.type === 'product');
  const packing = cart.lines.filter((l) => l.type === 'packing');
  const nm = (l: CartLine) => (l.names[locale] as string | null | undefined) || l.names.en;
  const Group = ({ title, lines }: { title: string; lines: CartLine[] }) => lines.length === 0 ? null : (
    <div><h3 className="mb-1.5 text-sm font-semibold text-navy-800">{title}</h3>
      <ul className="divide-y divide-navy-100 rounded-lg border border-navy-100">
        {lines.map((l) => <li key={l.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm"><span>{nm(l)}{l.notes ? <em className="ms-2 text-xs text-navy-700/60">({l.notes})</em> : null}</span><span className="font-semibold" dir="ltr">× {l.quantity}</span></li>)}
      </ul></div>
  );
  const sectionCls = 'grid gap-4 sm:grid-cols-2';

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6" aria-describedby="privacy-note">
      {Object.keys(errors).length > 0 && <Alert variant="error">{t('book.fixErrors')}</Alert>}

      <Card><CardHeader><CardTitle>1. {t('book.sender')}</CardTitle></CardHeader><CardBody className={sectionCls}>
        <Input label={`${t('book.f.senderName')} *`} value={f.sName} onChange={set('sName')} error={E('sName')} autoComplete="name" maxLength={100} />
        <Input label={`${t('book.f.mobile')} *`} value={f.sPhone} onChange={set('sPhone')} error={E('sPhone')} hint={t('book.hint.mobile')} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" />
        <Input label={`${t('book.f.cpr')} *`} value={f.sCpr} onChange={set('sCpr')} error={E('sCpr')} hint={t('book.hint.cpr')} inputMode="numeric" maxLength={9} dir="ltr" autoComplete="off" />
        <Select label={`${t('book.f.country')} *`} value={f.sCountry} onChange={set('sCountry')} error={E('sCountry')}>
          {SENDER_COUNTRIES.map((c) => <option key={c} value={c}>{countryName(c, locale)}</option>)}
        </Select>
        <div className="sm:col-span-2"><Textarea label={`${t('book.f.address')} *`} value={f.sAddress} onChange={set('sAddress')} error={E('sAddress')} maxLength={300} autoComplete="street-address" /></div>
        <Input label={`${t('book.f.email')} ${t('book.f.optional')}`} value={f.sEmail} onChange={set('sEmail')} error={E('sEmail')} type="email" autoComplete="email" dir="ltr" />
      </CardBody></Card>

      <Card><CardHeader><CardTitle>2. {t('book.receiver')}</CardTitle></CardHeader><CardBody className={sectionCls}>
        <Input label={`${t('book.f.receiverName')} *`} value={f.rName} onChange={set('rName')} error={E('rName')} maxLength={100} />
        <Input label={`${t('book.f.mobile')} *`} value={f.rPhone} onChange={set('rPhone')} error={E('rPhone')} hint={t('book.hint.mobile')} type="tel" inputMode="tel" dir="ltr" />
        <div className="sm:col-span-2"><Textarea label={`${t('book.f.address')} *`} value={f.rAddress} onChange={set('rAddress')} error={E('rAddress')} maxLength={300} /></div>
        <Input label={`${t('book.f.city')} *`} value={f.rCity} onChange={set('rCity')} error={E('rCity')} maxLength={80} />
        <Input label={`${t('book.f.village')} ${t('book.f.optional')}`} value={f.rVillage} onChange={set('rVillage')} error={E('rVillage')} maxLength={80} />
        <Input label={`${t('book.f.district')} *`} value={f.rDistrict} onChange={set('rDistrict')} error={E('rDistrict')} maxLength={80} />
        <Input label={`${t('book.f.policeStation')} ${t('book.f.optional')}`} value={f.rPolice} onChange={set('rPolice')} error={E('rPolice')} maxLength={100} />
        <div className="sm:col-span-2"><Input label={`${t('book.f.landmark')} ${t('book.f.optional')}`} value={f.rLandmark} onChange={set('rLandmark')} error={E('rLandmark')} maxLength={150} /></div>
      </CardBody></Card>

      <Card><CardHeader><CardTitle>3. {t('book.shipment')}</CardTitle></CardHeader><CardBody className={sectionCls}>
        <Select label={`${t('book.f.destCountry')} *`} value={f.dest} error={E('dest')}
          onChange={(e) => { setF((p) => ({ ...p, dest: e.target.value, cityId: '', cityText: '' })); setErrors((p) => { const n = { ...p }; delete n['shipment.destination_code']; delete n['shipment.destination_city_id']; return n; }); }}>
          <option value="">{t('book.f.select')}</option>
          {destinations.map((d) => <option key={d.code} value={d.code}>{pick(d as never, 'name', locale)}</option>)}
        </Select>
        <div className="space-y-2">
          <Select label={`${t('book.f.destCity')} *`} value={f.cityId} disabled={!dest} error={f.cityId === 'other' ? undefined : E('cityId')}
            onChange={(e) => { const id = e.target.value; const c = dest?.cities.find((x) => x.id === id);
              setF((p) => ({ ...p, cityId: id, rCity: p.rCity || (c ? pick(c as never, 'name', locale) : '') }));
              setErrors((p) => { const n = { ...p }; delete n['shipment.destination_city_id']; return n; }); }}>
            <option value="">{t('book.f.select')}</option>
            {dest?.cities.map((c) => <option key={c.id} value={c.id}>{pick(c as never, 'name', locale)}</option>)}
            {dest && <option value="other">{t('book.f.otherCity')}</option>}
          </Select>
          {f.cityId === 'other' && <Input aria-label={t('book.f.cityText')} placeholder={t('book.f.cityText')} value={f.cityText} onChange={set('cityText')} error={E('cityText')} maxLength={80} />}
        </div>
        <Input label={`${t('book.f.boxes')} *`} value={f.boxes} onChange={set('boxes')} error={E('boxes')} inputMode="numeric" dir="ltr" />
        <Input label={`${t('book.f.weight')} *`} value={f.weight} onChange={set('weight')} error={E('weight')} inputMode="decimal" dir="ltr" />
        <Select label={`${t('book.f.boxSize')} *`} value={f.boxSize} onChange={set('boxSize')} error={E('boxSize')}>
          <option value="">{t('book.f.select')}</option>{boxSizes.map((b) => <option key={b.code} value={b.code}>{pick(b as never, 'name', locale)}</option>)}
        </Select>
        <Select label={`${t('book.f.mode')} *`} value={f.mode} onChange={set('mode')} error={E('mode')}>
          <option value="">{t('book.f.select')}</option>{modes.map((m) => <option key={m.code} value={m.code}>{pick(m as never, 'name', locale)}</option>)}
        </Select>
        <div className="sm:col-span-2"><Textarea label={`${t('book.f.instructions')} ${t('book.f.optional')}`} value={f.instr} onChange={set('instr')} error={E('instr')} maxLength={500} /></div>
      </CardBody></Card>

      <Card><CardHeader><CardTitle>4. {t('book.contents')}</CardTitle><p className="mt-0.5 text-sm text-navy-700/70">{t('book.contentsHelp')}</p></CardHeader>
        <CardBody className="space-y-4">
          {!cart.hydrated ? <div className="h-16 animate-pulse rounded-lg bg-navy-50" aria-hidden /> : cargo.length === 0 ? (
            <Alert variant={errors['items'] ? 'error' : 'info'}>{t('book.noItems')} <Link href={`/${locale}/items`} className="font-semibold underline">{t('book.addItems')}</Link></Alert>
          ) : (<>
            <Group title={t('cart.cargoSection')} lines={cargo} />
            <Group title={t('book.products')} lines={products} />
            <Group title={t('book.packing')} lines={packing} />
            <Link href={`/${locale}/items`} className="inline-block text-sm font-medium text-royal-700 hover:underline">{t('book.editItems')}</Link>
            <span className="mx-2 text-navy-700/40">|</span>
            <Link href={`/${locale}/cart`} className="inline-block text-sm font-medium text-royal-700 hover:underline">{t('nav.cart')}</Link>
          </>)}
          {errors['items'] && cargo.length > 0 && <p className="text-xs text-red-600">{t(errors['items'])}</p>}
        </CardBody></Card>

      {/* honeypot: real users never see or fill this */}
      <div aria-hidden className="absolute -start-[9999px] h-0 w-0 overflow-hidden"><label>Leave this empty<input tabIndex={-1} autoComplete="off" value={f.hp_check} onChange={set('hp_check')} /></label></div>

      {serverMsg && <Alert variant="error">{t(serverMsg)}</Alert>}
      <p id="privacy-note" className="text-xs text-navy-700/70">{t('book.privacy')}</p>
      <Button type="submit" size="lg" loading={busy} className="w-full sm:w-auto"><Send className="h-5 w-5 rtl:-scale-x-100" />{busy ? t('book.submitting') : t('book.submit')}</Button>
    </form>
  );
}
