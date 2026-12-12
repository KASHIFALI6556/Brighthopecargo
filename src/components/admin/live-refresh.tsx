'use client';
import { useRealtimeRefresh } from '@/lib/realtime/use-realtime-refresh';

/** Invisible: keeps the surrounding server-rendered portal in sync without manual refresh. */
export function LiveRefresh({ tables }: { tables: string[] }) {
  useRealtimeRefresh(tables);
  return null;
}
