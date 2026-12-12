import { requireAgent } from '@/lib/agent/session';
import { ShipmentList } from '@/components/agent/shipment-list';
import { getT } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
/** Assigned bookings = bookings the office assigned to this agent (agent_id = me), still limited to the agent's hubs by RLS. */
export default async function AssignedBookings({ params, searchParams }: { params: { locale: Locale }; searchParams: Record<string, string | undefined> }) {
  const agent = await requireAgent(params.locale); const t = await getT(params.locale);
  return <div className="space-y-5"><h1 className="text-2xl font-bold">{t('a.agp.nav.assigned')}</h1><ShipmentList locale={params.locale} sp={searchParams} path="" userId={agent.id} mineOnly /></div>;
}
