'use client';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Alert } from '@/components/ui/alert';
import { useI18n } from '@/lib/i18n/provider';
import { paymentProofSchema, fieldErrors } from '@/lib/validation/public';

const KEY = 'bhc_idem_proof';
const MAX = 5 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const empty = { booking_ref: '', customer_name: '', amount: '', transaction_reference: '', notes: '', hp_check: '' };

export function PaymentProofForm() {
  const { t } = useI18n();
  const [f, setF] = useState(empty);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState<{ number: string; matched: boolean } | null>(null);
  const idem = useRef('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { idem.current = sessionStorage.getItem(KEY) || ''; } catch { /* ignore */ }
    if (!idem.current) { idem.current = crypto.randomUUID(); try { sessionStorage.setItem(KEY, idem.current); } catch { /* ignore */ } }
  }, []);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setF((p) => ({ ...p, [k]: e.target.value })); setErrors((p) => { const n = { ...p }; delete n[k]; return n; }); };
  const E = (k: string) => (errors[k] ? t(errors[k]) : undefined);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setMsg('');
    const parsed = paymentProofSchema.safeParse({ ...f, idempotency_key: idem.current });
    const errs: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error);
    if (!file) errs.file = 'v.required';
    else if (file.size > MAX) errs.file = 'payment.fileTooBig';
    else if (!OK_TYPES.includes(file.type)) errs.file = 'payment.fileType';
    if (Object.keys(errs).length || !parsed.success || !file) { setErrors(errs); requestAnimationFrame(() => (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus()); return; }

    setBusy(true);
    try {
      const fd = new FormData();
      fd.set('idempotency_key', idem.current);
      for (const [k, v] of Object.entries(f)) fd.set(k, v);
      fd.set('file', file);
      const res = await fetch('/api/payment-proofs', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setDone({ number: data.submissionNumber, matched: !!data.matched }); try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } }
      else if (res.status === 422 && data.errors) setErrors(data.errors);
      else if (res.status === 413 || data.error === 'file_too_large') setErrors({ file: 'payment.fileTooBig' });
      else if (data.error === 'file_type') setErrors({ file: 'payment.fileType' });
      else setMsg('payment.serverError');
    } catch { setMsg('payment.serverError'); }
    finally { setBusy(false); }
  }

  if (done) return (
    <div role="status" className="space-y-3 py-4 text-center">
      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" aria-hidden />
      <h3 className="text-xl font-bold">{t('payment.okTitle')}</h3>
      <p>{t('payment.okText')}</p>
      <p className="text-sm" dir="ltr">{t('payment.okRef')}: <strong>{done.number}</strong></p>
      {!done.matched && <Alert variant="info" className="text-start">{t('payment.notMatched')}</Alert>}
      <Button variant="secondary" onClick={() => { setDone(null); setF(empty); setFile(null); if (fileRef.current) fileRef.current.value = ''; idem.current = crypto.randomUUID(); try { sessionStorage.setItem(KEY, idem.current); } catch { /* ignore */ } }}>{t('payment.another')}</Button>
    </div>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={`${t('payment.snoField')} *`} value={f.booking_ref} onChange={set('booking_ref')} error={E('booking_ref')} dir="ltr" maxLength={40} />
        <Input label={`${t('payment.customerName')} *`} value={f.customer_name} onChange={set('customer_name')} error={E('customer_name')} maxLength={100} autoComplete="name" />
        <Input label={`${t('payment.amount')} *`} value={f.amount} onChange={set('amount')} error={E('amount')} inputMode="decimal" dir="ltr" />
        <Input label={t('payment.txnRef')} value={f.transaction_reference} onChange={set('transaction_reference')} error={E('transaction_reference')} dir="ltr" maxLength={80} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="proof-file" className="block text-sm font-medium text-navy-800">{t('payment.screenshot')} *</label>
        <input ref={fileRef} id="proof-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" aria-invalid={!!errors.file}
          onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErrors((p) => { const n = { ...p }; delete n.file; return n; }); }}
          className="block w-full rounded-lg border border-navy-100 bg-white p-2 text-sm file:me-3 file:rounded-md file:border-0 file:bg-sky-100 file:px-3 file:py-1.5 file:font-medium file:text-navy-800" />
        <p className="text-xs text-navy-700/70">{t('payment.screenshotHelp')}</p>
        {errors.file && <p className="text-xs text-red-600">{t(errors.file)}</p>}
      </div>
      <Textarea label={t('payment.notes')} value={f.notes} onChange={set('notes')} error={E('notes')} maxLength={1000} />
      <div aria-hidden className="absolute -start-[9999px] h-0 w-0 overflow-hidden"><label>Leave this empty<input tabIndex={-1} autoComplete="off" value={f.hp_check} onChange={set('hp_check')} /></label></div>
      {msg && <Alert variant="error">{t(msg)}</Alert>}
      <Button type="submit" loading={busy} size="lg"><Upload className="h-5 w-5" />{busy ? t('payment.submitting') : t('payment.submit')}</Button>
    </form>
  );
}
