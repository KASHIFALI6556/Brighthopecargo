import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/** Application-level audit entry (row-level changes are logged by DB triggers). */
export async function writeAudit(entry: { actorId?: string | null; actorRole?: string | null; action: string; table?: string; recordId?: string; data?: Record<string, unknown> }) {
  try {
    await createAdminClient().from('audit_logs').insert({
      actor_id: entry.actorId ?? null, actor_role: entry.actorRole ?? null, action: entry.action,
      table_name: entry.table ?? null, record_id: entry.recordId ?? null, new_data: entry.data ?? null,
    });
  } catch (e) { console.error('audit write failed', e); }
}
