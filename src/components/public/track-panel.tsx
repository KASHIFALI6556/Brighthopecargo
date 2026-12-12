'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/lib/i18n/provider';
import { formatDate, formatDateTime, nf } from '@/lib/i18n/localized';
import { cn } from '@/lib/utils';

interface TimelineEntry { status: string; at: string; note: string | null; location: string | null }
interface Result {
  reference: string | null; booking_number: string | null; matched_tracking: string | null; booked_at: string;
  sender: string; receiver: string; destination: { en: string; ar: string | null; ur: string | null } | null; destination_city: string | null;
  boxes: number | null; weight_kg: number | null; status: string; status_at: string; estimated_delivery: string | null; timeline: TimelineEntry[];
}
const STEPS = ['booking_received', 'booking_confirmed', 'processing', 'packed', 'dispatched', 'in_transit', 'arrived_at_hub', 'customs_clearance', 'out_for_delivery', 'delivered'];

export function TrackPanel({ initialQuery = '', compact = false }: { initialQuery?: string; compact?: boolean }) {
  const { t, locale } = useI18n();
  const [q, setQ] = useState(initialQuery);
  const [state, setState] = useState<'idle' | 'loading' | 'found' | 'notfound' | 'error' | 'short'>('idle');
  const [res, setRes] = useState<Result | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const run = useCallback(async (raw: string) => {
    const v = raw.trim();
    if (v.length < 4) { setState('short'); return; }
    setState('loading');
    try {
      const r = await fetch(`/api/track?q=${encodeURIComponent(v)}`, { cache: 'no-store' });
      if (r.status === 404) { setRes(null); setState('notfound'); return; }
      if (!r.ok) { setState('error'); return; }
      setRes(await r.json()); setState('found');
      window.history.replaceState(null, '', `?q=${encodeURIComponent(v)}`);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch { setState('error'); }
  }, []);

  useEffect(() => { if (initialQuery) run(initialQuery); }, [initialQuery, run]);

  // Live updates: the public page cannot use Supabase Realtime (anonymous users must not see raw tables),
  // so it silently re-reads the sanitised tracking API while the tab is visible. No spinner, no scroll jump.
  const key = res ? (res.matched_tracking ?? res.reference ?? res.booking_number ?? '') : '';
  useEffect(() => {
    if (state !== 'found' || !key || res?.status === 'delivered' || res?.status === 'cancelled') return;
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(`/api/track?q=${encodeURIComponent(key)}`, { cache: 'no-store' });
        if (!stop && r.ok) { const j = (await r.json()) as Result; setRes((old) => (old && old.status_at === j.status_at && old.timeline.length === j.timeline.length ? old : j)); }
      } catch { /* offline: keep showing the last result */ }
    };
    const id = setInterval(tick, 30_000);
    const onVis = () => { if (document.visibilityState === 'visible') void tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [state, key, res?.status]);

  const dest = res?.destination ? ((res.destination[locale] as string | null) || res.destination.en) : null;
  const idx = res ? STEPS.indexOf(res.status) : -1;
  const special = res && (res.status === 'on_hold' || res.status === 'cancelled');
  const num = (n: number | null) => (n === null ? '—' : new Intl.NumberFormat(nf(locale), { maximumFractionDigits: 3 }).format(n));
  const label = (s: string) => t(`track.status.${s}`);

  return (
    <div className="space-y-6">
      <form onSubmit={(e) => { e.preventDefault(); run(q); }} className={cn('flex flex-col gap-3 sm:flex-row', compact && 'sm:items-end')} role="search" aria-label={t('track.title')}>
        <div className="flex-1">
          <Input aria-label={t('track.subtitle')} placeholder={t('track.placeholder')} value={q} onChange={(e) => setQ(e.target.value)} maxLength={40} dir="ltr" autoComplete="off"
            className="h-12 text-base uppercase placeholder:normal-case" error={state === 'short' ? t('track.tooShort') : undefined} />
        </div>
        <Button type="submit" size="lg" loading={state === 'loading'} className="sm:min-w-36"><Search className="h-5 w-5" />{state === 'loading' ? t('track.searching') : t('track.button')}</Button>
      </form>

      <div aria-live="polite">
        {state === 'notfound' && <Alert variant="error">{t('track.notFound')}</Alert>}
        {state === 'error' && <Alert variant="error">{t('track.error')}</Alert>}
      </div>

      {state === 'found' && res && (
        <div ref={resultRef} className="scroll-mt-40 space-y-5" data-testid="track-result">
          <Card><CardBody className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-navy-700/70">{t('track.currentStatus')}</p>
                <p className={cn('text-2xl font-extrabold', special ? 'text-amber-600' : 'text-royal-700')} data-testid="status">{label(res.status)}</p>
                <p className="text-sm text-navy-700/70">{t('track.latestUpdate')}: {formatDateTime(res.status_at, locale)}</p>
              </div>
              <div className="space-y-0.5 text-sm" dir="ltr">
                {res.booking_number && <p>{t('track.sno')}: <strong>{res.booking_number}</strong></p>}
                {res.reference && <p>{t('track.reference')}: <strong>{res.reference}</strong></p>}
                {res.matched_tracking && <p>{t('track.trackingNo')}: <strong>{res.matched_tracking}</strong></p>}
              </div>
            </div>
            {res.status === 'on_hold' && <Alert variant="info"><AlertTriangle className="me-1 inline h-4 w-4" />{t('track.holdNote')}</Alert>}
            {res.status === 'cancelled' && <Alert variant="error">{t('track.cancelledNote')}</Alert>}
            {!special && (
              <ol className="flex gap-1 overflow-x-auto pb-1" aria-label={t('track.progress')}>
                {STEPS.map((s, i) => (
                  <li key={s} aria-current={i === idx ? 'step' : undefined} className="min-w-[74px] flex-1 text-center">
                    <div className={cn('mx-auto h-2 rounded-full', i <= idx ? 'bg-royal-600' : 'bg-navy-100')} />
                    <p className={cn('mt-1 text-[10px] leading-tight', i === idx ? 'font-bold text-royal-700' : 'text-navy-700/60')}>{label(s)}</p>
                  </li>
                ))}
              </ol>
            )}
          </CardBody></Card>

          <Card><CardBody>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                [t('track.bookingDate'), formatDate(res.booked_at, locale)],
                [t('track.sender'), <span key="s" dir="ltr">{res.sender || '—'}</span>],
                [t('track.receiver'), <span key="r" dir="ltr">{res.receiver || '—'}</span>],
                [t('track.destination'), [dest, res.destination_city].filter(Boolean).join(' — ') || '—'],
                [t('track.boxes'), num(res.boxes)],
                [t('track.weight'), `${num(res.weight_kg)} ${t('track.kg')}`],
                [t('track.estimatedDelivery'), res.estimated_delivery ? formatDate(res.estimated_delivery, locale) : t('track.notAvailable')],
              ].map(([k, v], i) => <div key={i}><dt className="text-xs uppercase tracking-wide text-navy-700/70">{k}</dt><dd className="mt-0.5 font-semibold text-navy-900">{v}</dd></div>)}
            </dl>
            <p className="mt-4 text-xs text-navy-700/60">{t('track.privacyNote')}</p>
          </CardBody></Card>

          <Card><CardHeader><CardTitle>{t('track.timeline')}</CardTitle></CardHeader><CardBody>
            <ol className="relative space-y-5 border-s-2 border-sky-200 ps-5">
              {res.timeline.map((e, i) => (
                <li key={i} className="relative">
                  <span className={cn('absolute -start-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-white', i === 0 ? 'bg-royal-600' : 'bg-sky-300')} />
                  <p className="font-semibold text-navy-900">{label(e.status)}{e.note ? ` — ${e.note}` : ''}</p>
                  <p className="text-sm text-navy-700/70">{formatDateTime(e.at, locale)}{e.location ? ` · ${e.location}` : ''}</p>
                </li>
              ))}
            </ol>
          </CardBody></Card>
        </div>
      )}
    </div>
  );
}
