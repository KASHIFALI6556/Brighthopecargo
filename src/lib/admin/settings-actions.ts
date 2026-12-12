import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAudit } from '@/lib/audit';
import { SETTING_KEYS } from './settings';

/** Read all settings (service role: includes private ones). Callers must have been authorised. */
export async function readAllSettings(): Promise<Record<string, unknown>> {
  const { data } = await createAdminClient().from('company_settings').select('key,value'); const o: Record<string, unknown> = {};
  for (const r of data ?? []) o[r.key] = r.value; return o;
}
const E164 = /^\+[1-9]\d{7,14}$/; const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Validate + upsert. `allowedPerm` restricts to the keys the caller's permission covers. Returns an error code or null. */
export async function writeSettings(actorId: string, fd: FormData, keys: string[], hasPerm: (p: string) => boolean): Promise<string | null> {
  const db = createAdminClient(); const rows: { key: string; value: unknown; is_public: boolean; updated_by: string }[] = [];
  for (const k of keys) {
    const def = SETTING_KEYS[k]; if (!def || !hasPerm(def.perm)) continue;
    if (def.type === 'bool') { rows.push({ key: k, value: fd.get(k) === 'on', is_public: def.public, updated_by: actorId }); continue; }
    const raw = fd.get(k); const v = typeof raw === 'string' ? raw.trim() : ''; if (raw === null) continue;
    let value: unknown = v;
    if (def.type === 'number') { const n = Number(v); if (!(n >= 0 && n <= 100)) return 'invalid_amount'; value = n; }
    if (def.type === 'email' && !EMAIL.test(v)) return 'invalid_email';
    if (def.type === 'phone' && v !== '' && !E164.test(v)) return 'invalid_phone';
    if ((k === 'company_name' || k === 'email') && v === '') return 'required';
    if (def.type === 'longtext' && v.length > 20000) return 'too_long'; if (def.type === 'text' && v.length > 300) return 'too_long';
    rows.push({ key: k, value, is_public: def.public, updated_by: actorId });
  }
  if (rows.length === 0) return 'forbidden';
  // whatsapp_1 / whatsapp_2 are stored together as the public "whatsapp" array that the site reads
  const w1 = rows.find((r) => r.key === 'whatsapp_1'); const w2 = rows.find((r) => r.key === 'whatsapp_2');
  if (w1 || w2) { const arr = [w1?.value, w2?.value].filter((x): x is string => typeof x === 'string' && x !== ''); if (arr.length === 0) return 'required'; rows.push({ key: 'whatsapp', value: arr, is_public: true, updated_by: actorId }); }
  const out = rows.filter((r) => r.key !== 'whatsapp_1' && r.key !== 'whatsapp_2');
  const { error } = await db.from('company_settings').upsert(out, { onConflict: 'key' }); if (error) return 'failed';
  await writeAudit({ actorId, action: 'settings.update', table: 'company_settings', data: { keys: out.map((r) => r.key) } });
  return null;
}
