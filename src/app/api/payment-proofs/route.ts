import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { paymentProofSchema, fieldErrors } from '@/lib/validation/public';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const MAX = 5 * 1024 * 1024;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Identify the file by its CONTENT (magic bytes), never by the client-supplied name or MIME type. */
function sniff(b: Uint8Array): { mime: string; ext: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { mime: 'image/png', ext: 'png' };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { mime: 'image/webp', ext: 'webp' };
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

export async function POST(req: Request) {
  if (!hasSupabaseEnv()) return json({ error: 'not_configured' }, 503);
  if (Number(req.headers.get('content-length') ?? 0) > MAX + 100_000) return json({ error: 'file_too_large' }, 413);
  if (!rateLimit(`proof:${clientIp(req)}`, 10, 60 * 60 * 1000)) return json({ error: 'rate_limited' }, 429);

  let form: FormData;
  try { form = await req.formData(); } catch { return json({ error: 'bad_form' }, 400); }

  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string'));
  const parsed = paymentProofSchema.safeParse(fields);
  if (!parsed.success) return json({ errors: fieldErrors(parsed.error) }, 422);
  if (parsed.data.hp_check) return json({ ok: true, bot: true });

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return json({ errors: { file: 'v.required' } }, 422);
  if (file.size > MAX) return json({ error: 'file_too_large' }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return json({ error: 'file_type' }, 422);

  const db = createAdminClient();
  const now = new Date();
  const path = `public/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${kind.ext}`;
  const up = await db.storage.from('payment-proofs').upload(path, bytes, { contentType: kind.mime, upsert: false });
  if (up.error) { console.error('[proof] upload failed:', up.error.message); return json({ error: 'server_error' }, 500); }

  const { data, error } = await db.rpc('submit_payment_proof', { p: {
    idempotency_key: parsed.data.idempotency_key, booking_ref: parsed.data.booking_ref, customer_name: parsed.data.customer_name,
    amount: parsed.data.amount, transaction_reference: parsed.data.transaction_reference, notes: parsed.data.notes,
    storage_path: path, file_name: file.name.slice(0, 120), mime_type: kind.mime,
  } });
  if (error || data?.duplicate) {
    await db.storage.from('payment-proofs').remove([path]);      // don't leave orphan files behind
    if (error) { console.error('[proof] rpc failed:', error.message); return json({ error: 'server_error' }, 500); }
  }
  // Status is ALWAYS "pending" (Pending Verification): a screenshot never confirms a payment.
  return json({ submissionNumber: data.submission_number, matched: data.matched, duplicate: data.duplicate, status: 'pending' });
}
