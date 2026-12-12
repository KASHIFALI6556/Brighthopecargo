import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

const OK = ['image/jpeg', 'image/png', 'image/webp'];
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const MAX_BYTES = 5 * 1024 * 1024;

/** Validates and stores an image under <agentId>/<kind>/<uuid>.<ext>. Call ONLY after the caller has been authorised. */
export async function saveAgentImage(agentId: string, kind: string, file: FormDataEntryValue | null): Promise<{ path?: string; error?: string }> {
  if (!file || typeof file === 'string' || file.size === 0) return {};
  if (!OK.includes(file.type)) return { error: 'bad_file_type' };
  if (file.size > MAX_BYTES) return { error: 'file_too_large' };
  const buf = Buffer.from(await file.arrayBuffer());
  // magic-number check: do not trust the browser-declared MIME type
  const sig = buf.subarray(0, 12);
  const isPng = sig[0] === 0x89 && sig[1] === 0x50; const isJpg = sig[0] === 0xff && sig[1] === 0xd8; const isWebp = sig.toString('ascii', 0, 4) === 'RIFF' && sig.toString('ascii', 8, 12) === 'WEBP';
  if (!(isPng || isJpg || isWebp)) return { error: 'bad_file_type' };
  const path = `${agentId}/${kind.replace(/[^a-z_]/g, '')}/${crypto.randomUUID()}.${EXT[file.type]}`;
  const { error } = await createAdminClient().storage.from('agent-uploads').upload(path, buf, { contentType: file.type, upsert: false });
  return error ? { error: 'upload_failed' } : { path };
}

/** data:image/png;base64,… (signature pad) -> stored PNG. */
export async function saveDataUrlPng(agentId: string, kind: string, dataUrl: string): Promise<{ path?: string; error?: string }> {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return {};
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length === 0 || buf.length > MAX_BYTES || buf[0] !== 0x89 || buf[1] !== 0x50) return { error: 'bad_file_type' };
  const path = `${agentId}/${kind.replace(/[^a-z_]/g, '')}/${crypto.randomUUID()}.png`;
  const { error } = await createAdminClient().storage.from('agent-uploads').upload(path, buf, { contentType: 'image/png', upsert: false });
  return error ? { error: 'upload_failed' } : { path };
}

/** Short-lived signed URLs. The caller must only pass paths it read through an RLS-scoped query. */
export async function signedUrls(paths: (string | null | undefined)[], onlyPrefix?: string): Promise<Record<string, string>> {
  // `onlyPrefix`: an agent may only be given links to its own uploads (a path column could have been set by a direct RPC call).
  const list = Array.from(new Set(paths.filter((p): p is string => !!p && !p.includes('..') && (!onlyPrefix || p.startsWith(onlyPrefix)))));
  if (!list.length) return {};
  const { data } = await createAdminClient().storage.from('agent-uploads').createSignedUrls(list, 600);
  const out: Record<string, string> = {};
  data?.forEach((d) => { if (d.path && d.signedUrl) out[d.path] = d.signedUrl; });
  return out;
}
