'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/**
 * Subscribes to Postgres changes (RLS still filters what this user may receive) and refreshes the
 * current server-rendered page. Events are coalesced (many rows -> one refresh), the channel
 * re-syncs after every reconnect, and the page is refreshed when the tab becomes visible again so
 * nothing missed while offline/asleep stays stale.
 */
export function useRealtimeRefresh(tables: string[], opts: { debounceMs?: number } = {}) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = tables.join(',');
  useEffect(() => {
    const supabase = createClient();
    const debounceMs = opts.debounceMs ?? 800;
    const refresh = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => router.refresh(), debounceMs); };
    let wasDown = false;
    let ch = supabase.channel(`live-${key}-${Math.random().toString(36).slice(2, 8)}`);
    for (const table of key.split(',')) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') { if (wasDown) refresh(); wasDown = false; }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') wasDown = true;
    });
    const onVis = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', refresh);
    return () => {
      document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', refresh);
      if (timer.current) clearTimeout(timer.current);
      void supabase.removeChannel(ch);
    };
  }, [key, router, opts.debounceMs]);
}
