// PRODUCTION bootstrap: creates (or promotes) the FIRST Super Admin. Run once, from your own computer.
//   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//   BHC_ADMIN_EMAIL=you@company.com BHC_ADMIN_USERNAME=owner node scripts/create-super-admin.mjs
// The password is typed at the prompt (hidden) or passed as BHC_ADMIN_PASSWORD. It is never stored in the repository.
// The service-role key is used only for this one command and is never sent to the browser.
import { createClient } from '@supabase/supabase-js';
import readline from 'node:readline';

const fail = (m) => { console.error(`✖ ${m}`); process.exit(1); };
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = (process.env.BHC_ADMIN_EMAIL ?? '').trim().toLowerCase();
const username = (process.env.BHC_ADMIN_USERNAME ?? '').trim().toLowerCase();
if (!url || !key) fail('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Set BHC_ADMIN_EMAIL to a real mailbox you control (used for password reset).');
if (!/^[a-z0-9._-]{3,30}$/.test(username)) fail('Set BHC_ADMIN_USERNAME (3-30 chars: a-z 0-9 . _ -).');
if (/\.test$|example\./.test(email)) fail('Use a real email address, not a placeholder.');

function ask(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const w = rl._writeToOutput; rl._writeToOutput = (s) => { if (s.includes(q)) w.call(rl, s); };   // hide typing
    rl.question(q, (a) => { rl.close(); console.log(); resolve(a); });
  });
}
const password = process.env.BHC_ADMIN_PASSWORD ?? await ask('Choose a strong password (min 12 chars): ');
if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) fail('Password needs 12+ chars with upper-case, lower-case and a digit.');

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: role, error: re } = await db.from('roles').select('id').eq('code', 'super_admin').single();
if (re || !role) fail('Roles not found — run the database migrations first.');
const { data: existing } = await db.from('profiles').select('id').eq('role_id', role.id).limit(1);
if (existing?.length && process.env.BHC_ALLOW_ANOTHER !== 'true') fail('A Super Admin already exists. Create more from the admin panel (Staff), or set BHC_ALLOW_ANOTHER=true.');

const created = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { username, full_name: username } });
if (created.error) fail(created.error.message);
const { error: pe } = await db.from('profiles').update({ role_id: role.id, is_active: true, must_change_password: false, username }).eq('id', created.data.user.id);
if (pe) fail(`profile: ${pe.message}`);
await db.from('staff').upsert({ profile_id: created.data.user.id, employee_code: `EMP-${username.toUpperCase()}` }, { onConflict: 'profile_id' });
console.log(`✓ Super Admin "${username}" created. Sign in at /office (or /login) and enable 2-step protections on the mailbox ${email}.`);
