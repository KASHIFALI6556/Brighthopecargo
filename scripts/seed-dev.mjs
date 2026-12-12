// Usage: npm run seed:dev   (loads .env.local)
// Creates DEMO hubs + DEMO accounts. Refuses to run in production or against a remote project unless explicitly allowed.
import { createClient } from '@supabase/supabase-js';
import { DEV_ACCOUNTS, DEV_HUBS } from './dev-accounts.mjs';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const fail = (m) => { console.error(`✖ ${m}`); process.exit(1); };

if (process.env.NODE_ENV === 'production') fail('Refusing to seed demo accounts when NODE_ENV=production.');
if (process.env.ALLOW_DEV_SEED !== 'true') fail('Set ALLOW_DEV_SEED=true in .env.local to confirm this is a development database.');
if (!url || !key) fail('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
const isLocal = /localhost|127\.0\.0\.1/.test(url);
if (!isLocal && process.env.ALLOW_REMOTE_DEV_SEED !== 'true')
  fail(`${url} is not a local Supabase instance. Set ALLOW_REMOTE_DEV_SEED=true only for a throwaway dev project — never production.`);

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const domain = 'dev.brighthopecargo.test';   // reserved .test TLD: can never receive real mail

const one = async (q, what) => { const { data, error } = await q; if (error || !data) fail(`${what}: ${error?.message ?? 'not found'}`); return data; };

console.log('Seeding demo hubs…');
for (const h of DEV_HUBS) {
  const dest = await one(db.from('destinations').select('id').eq('code', h.country).single(), `destination ${h.country} (run migrations first)`);
  const { error } = await db.from('hubs').upsert({ code: h.code, name: h.name, destination_id: dest.id, is_origin: !!h.is_origin }, { onConflict: 'code' });
  if (error) fail(`hub ${h.code}: ${error.message}`);
}
const hubRows = await one(db.from('hubs').select('id,code'), 'hubs');
const hubId = Object.fromEntries(hubRows.map((h) => [h.code, h.id]));
const roleRows = await one(db.from('roles').select('id,code'), 'roles');
const roleId = Object.fromEntries(roleRows.map((r) => [r.code, r.id]));

console.log('Seeding demo accounts…');
for (const a of DEV_ACCOUNTS) {
  const email = `${a.username}@${domain}`;
  let userId;
  const created = await db.auth.admin.createUser({ email, password: a.password, email_confirm: true, user_metadata: { username: a.username, full_name: a.name } });
  if (created.error) {
    if (/already|registered|exists/i.test(created.error.message)) {
      const { data: p } = await db.from('profiles').select('id').eq('username', a.username).maybeSingle();
      userId = p?.id;
      if (!userId) fail(`${a.username}: exists in Auth but has no profile; delete it and re-run.`);
    } else if (/password/i.test(created.error.message)) {
      fail(`${a.username}: Supabase rejected the password "${a.password}" (${created.error.message}).\n  Lower "Minimum password length" in Auth settings (local: [auth] minimum_password_length in supabase/config.toml) for DEV only, then re-run.`);
    } else fail(`${a.username}: ${created.error.message}`);
  } else userId = created.data.user.id;

  const { error: pe } = await db.from('profiles').update({ role_id: roleId[a.role], full_name: a.name, must_change_password: true, is_active: true }).eq('id', userId);
  if (pe) fail(`${a.username} profile: ${pe.message}`);

  if (a.role === 'agent') {
    await db.from('agents').upsert({ profile_id: userId, agent_code: `AG-${a.username.toUpperCase()}`, is_all_hubs: !!a.allHubs }, { onConflict: 'profile_id' });
    await db.from('agent_hubs').delete().eq('agent_id', userId);
    const hubs = (a.hubs ?? []).map((c) => ({ agent_id: userId, hub_id: hubId[c] }));
    if (hubs.length) await db.from('agent_hubs').insert(hubs);
  } else {
    await db.from('staff').upsert({ profile_id: userId, employee_code: `EMP-${a.username.toUpperCase()}` }, { onConflict: 'profile_id' });
  }
  console.log(`  ✓ ${a.username.padEnd(11)} ${a.role.padEnd(11)} (must change password on first login)`);
}
console.log('\nDone. Sign in with the username (e.g. "superadmin") — the app maps it to its dev email.\nRemember: these accounts are for development only. Delete them before go-live.');
