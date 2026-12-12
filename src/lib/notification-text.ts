/**
 * Notifications are stored once (English title/body written by the database triggers) but must be SHOWN in the
 * viewer's language. Known types are mapped to dictionary keys; anything unknown falls back to the stored text.
 */
type T = (key: string, vars?: Record<string, string | number>) => string;
export interface NotifLike { type: string; title: string; body: string | null; data?: Record<string, unknown> | null }

const TYPED = new Set(['new_request', 'pending_approval', 'payment_proof', 'new_order', 'agent_booking', 'delivery', 'agent_activity', 'booking_update',
  'assignment', 'reassigned', 'delivery_task', 'booking_received', 'booking_confirmed', 'shipment_dispatched', 'shipment_arrived', 'out_for_delivery',
  'delivered', 'payment_verified', 'payment_rejected', 'agent_message', 'agent_collection', 'collection_status', 'request_status', 'hub_note']);

export function notifTitle(t: T, n: NotifLike): string {
  if (!TYPED.has(n.type)) return n.title;
  const label = t(`a.nt.type.${n.type}`);
  if (label.startsWith('a.nt.type.')) return n.title;
  // titles that carry a reference/name: "Delivered: BK-1", "NEW BOOKING FROM ALI"
  const m = /^(?:[^:]*:\s*|.*\bFROM\s+)(.+)$/.exec(n.title);
  return m && ['new_request', 'pending_approval', 'agent_activity', 'booking_update', 'assignment', 'reassigned', 'delivery_task', 'delivery', 'agent_booking'].includes(n.type) ? `${label}: ${m[1]}` : label;
}

export function notifBody(t: T, n: NotifLike): string | null {
  const st = typeof n.data?.status === 'string' ? n.data.status : null;
  if ((n.type === 'agent_activity' || n.type === 'booking_update') && st) {
    const v = t(`a.state.${st}`); return v.startsWith('a.state.') ? n.body : v;
  }
  return n.body;
}
