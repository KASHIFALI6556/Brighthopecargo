'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { notifBody, notifTitle } from '@/lib/notification-text';
import { useI18n } from '@/lib/i18n/provider';
import { cn } from '@/lib/utils';

interface N { id: string; type: string; title: string; body: string | null; created_at: string; is_read: boolean; data: Record<string, string> }  // eslint-disable-line

/** Two-tone chime via Web Audio (no audio file needed). Browsers only allow sound after the first user interaction. */
function chime() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    [[880, 0], [1175, 0.18]].forEach(([f, at]) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.35);
      o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.4);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch { /* audio not available */ }
}

export function NotificationBell({ initialUnread, portal = 'admin', userId }: { initialUnread: number; portal?: 'admin' | 'agent'; userId?: string }) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<N[]>([]);
  const [unread, setUnread] = useState(initialUnread);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<N | null>(null);
  const seen = useRef<Set<string> | null>(null);

  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  useEffect(() => { try { const m = localStorage.getItem('bhc-mute') === '1'; setMuted(m); mutedRef.current = m; } catch { /* storage unavailable */ } }, []);
  const toggleMute = () => { const m = !mutedRef.current; mutedRef.current = m; setMuted(m); try { localStorage.setItem('bhc-mute', m ? '1' : '0'); } catch { /* ignore */ } };

  const announce = useCallback((n: N) => {
    if (!mutedRef.current) chime();
    setToast(n); setTimeout(() => setToast((c) => (c?.id === n.id ? null : c)), 8000);
  }, []);

  /** Full resync from the API. Also the safety net after reconnects and for missed realtime events. */
  const poll = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/notifications', { cache: 'no-store' });
      if (!r.ok) return;
      const j = (await r.json()) as { items: N[]; unread: number };
      setItems(j.items); setUnread(j.unread);
      const fresh = j.items.filter((n) => !n.is_read && !seen.current?.has(n.id));
      if (seen.current && fresh.length) announce(fresh[0]);
      seen.current = new Set(j.items.map((n) => n.id));
    } catch { /* offline: try again next tick */ }
  }, [announce]);

  useEffect(() => {
    void poll();
    const slow = setInterval(poll, 45_000);                         // fallback only; realtime delivers instantly
    const onVis = () => { if (document.visibilityState === 'visible') void poll(); };
    document.addEventListener('visibilitychange', onVis); window.addEventListener('online', onVis);
    let ch: ReturnType<ReturnType<typeof createClient>['channel']> | null = null;
    const sb = createClient();
    if (userId) {
      let wasDown = false;
      ch = sb.channel(`notif-${userId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (p) => {
          const n = p.new as N;
          if (seen.current?.has(n.id)) return;                     // duplicate delivery (reconnect replay / poll raced us)
          seen.current?.add(n.id);
          setItems((old) => [n, ...old.filter((o) => o.id !== n.id)].slice(0, 30));
          setUnread((u) => u + 1);
          announce(n);
        })
        .subscribe((st) => {
          if (st === 'SUBSCRIBED') { if (wasDown) void poll(); wasDown = false; } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') wasDown = true;
        });
    }
    return () => { clearInterval(slow); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', onVis); if (ch) void sb.removeChannel(ch); };
  }, [poll, announce, userId]);

  const markAll = async () => { await fetch('/api/admin/notifications', { method: 'POST' }); await poll(); };
  const markOne = (n: N) => { if (n.is_read) return; setItems((o) => o.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))); setUnread((u) => Math.max(0, u - 1)); void fetch('/api/admin/notifications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: n.id }) }); };
  const href = (n: N) => portal === 'agent' ? `/${locale}/agent/notifications` : (n.type === 'new_request' || n.type === 'pending_approval') && n.data.request_id ? `/${locale}/admin/requests/${n.data.request_id}` : `/${locale}/admin/notifications`;

  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label={t('a.nav.notifications')} className="relative rounded-lg p-2 hover:bg-navy-50">
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute -end-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-[18px] text-white">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute end-0 z-30 mt-2 w-80 rounded-xl border border-navy-100 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3"><span className="font-semibold">{t('a.nav.notifications')}</span>
            <span className="flex items-center gap-3"><button onClick={toggleMute} className="text-xs text-navy-700/70 hover:underline" aria-pressed={muted}>{muted ? t('a.notif.unmute') : t('a.notif.mute')}</button>
            <button onClick={markAll} className="text-xs text-royal-700 hover:underline">{t('a.notif.markAll')}</button></span></div>
          <ul className="max-h-80 divide-y divide-navy-100 overflow-y-auto">
            {items.length === 0 && <li className="p-4 text-sm text-navy-700/70">{t('a.notif.none')}</li>}
            {items.slice(0, 8).map((n) => (
              <li key={n.id}><Link href={href(n)} onClick={() => { markOne(n); setOpen(false); }} className={cn('block px-4 py-3 text-sm hover:bg-sky-50', !n.is_read && 'bg-sky-50/70')}>
                <span className="font-medium">{notifTitle(t, n)}</span>{notifBody(t, n) && <span className="block text-xs text-navy-700/70">{notifBody(t, n)}</span>}</Link></li>
            ))}
          </ul>
          <Link href={`/${locale}/admin/notifications`} onClick={() => setOpen(false)} className="block border-t border-navy-100 px-4 py-2 text-center text-sm text-royal-700 hover:underline">{t('a.notif.viewAll')}</Link>
        </div>
      )}
      {toast && (
        <div role="status" className="fixed end-4 top-20 z-50 w-80 rounded-xl border-s-4 border-amber-400 bg-white p-4 shadow-xl">
          <button onClick={() => setToast(null)} className="absolute end-2 top-2 text-navy-700/60" aria-label="close"><X className="h-4 w-4" /></button>
          <p className="font-bold text-navy-900">{notifTitle(t, toast)}</p>{notifBody(t, toast) && <p className="text-sm text-navy-700">{notifBody(t, toast)}</p>}
          <Link href={href(toast)} className="mt-2 inline-block text-sm font-medium text-royal-700 hover:underline" onClick={() => { markOne(toast); setToast(null); }}>{t('a.notif.open')}</Link>
        </div>
      )}
    </div>
  );
}
