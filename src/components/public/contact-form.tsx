'use client';
import { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Alert } from '@/components/ui/alert';
import { useI18n } from '@/lib/i18n/provider';
import { contactSchema, fieldErrors } from '@/lib/validation/public';

const empty = { name: '', email: '', phone: '', subject: '', message: '', hp_check: '' };

export function ContactForm() {
  const { t, locale } = useI18n();
  const [f, setF] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [ok, setOk] = useState(false);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setF((p) => ({ ...p, [k]: e.target.value })); setErrors((p) => { const n = { ...p }; delete n[k]; return n; }); };
  const E = (k: string) => (errors[k] ? t(errors[k]) : undefined);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setMsg('');
    const parsed = contactSchema.safeParse({ ...f, language: locale });
    if (!parsed.success) { setErrors(fieldErrors(parsed.error)); requestAnimationFrame(() => (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus()); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setOk(true); setF(empty); } else if (res.status === 422 && data.errors) setErrors(data.errors); else setMsg('contact.serverError');
    } catch { setMsg('contact.serverError'); } finally { setBusy(false); }
  }

  if (ok) return <div role="status" className="space-y-2 py-6 text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" aria-hidden /><h3 className="text-xl font-bold">{t('contact.okTitle')}</h3><p>{t('contact.okText')}</p>
    <Button variant="secondary" onClick={() => setOk(false)}>{t('contact.send')}</Button></div>;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={`${t('contact.name')} *`} value={f.name} onChange={set('name')} error={E('name')} maxLength={100} autoComplete="name" />
        <Input label={t('contact.subject')} value={f.subject} onChange={set('subject')} error={E('subject')} maxLength={150} />
        <Input label={t('contact.email')} type="email" value={f.email} onChange={set('email')} error={E('email')} dir="ltr" autoComplete="email" />
        <Input label={t('contact.phone')} type="tel" value={f.phone} onChange={set('phone')} error={E('phone')} dir="ltr" autoComplete="tel" />
      </div>
      <Textarea label={`${t('contact.message')} *`} value={f.message} onChange={set('message')} error={E('message')} maxLength={4000} className="min-h-[140px]" />
      <div aria-hidden className="absolute -start-[9999px] h-0 w-0 overflow-hidden"><label>Leave this empty<input tabIndex={-1} autoComplete="off" value={f.hp_check} onChange={set('hp_check')} /></label></div>
      {msg && <Alert variant="error">{t(msg)}</Alert>}
      <Button type="submit" loading={busy}><Send className="h-4 w-4 rtl:-scale-x-100" />{busy ? t('contact.sending') : t('contact.send')}</Button>
    </form>
  );
}
