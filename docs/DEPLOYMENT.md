# Bright Hope Cargo — Production deployment guide

Follow the sections in order. Nothing here requires putting a secret into the source code.

## 1. What you need
- A Supabase account (Pro plan recommended for production: daily backups, no pausing).
- A Vercel account (or any Node 18+ host) and a GitHub repository for the code.
- Your domain name (e.g. `brighthopecargo.com`).

## 2. Create the Supabase project
1. Supabase dashboard → **New project**. Pick the region closest to Bahrain (e.g. *Frankfurt* or *Mumbai*). Save the database password in a password manager.
2. **Project Settings → API**: copy `Project URL`, `anon public` key and `service_role` key. The service-role key bypasses all security — it goes only into the host's *server* environment variables.

## 3. Apply the database migrations
Migrations are in `supabase/migrations/0001 … 0017` and are **additive** (they never drop or empty production tables).
Pick one method:
- **Supabase CLI (recommended):** `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`.
- **SQL editor:** open each file in order and run it. Stop at the first error and fix it before continuing.

Re-running is safe only for the CLI (it tracks applied files). Never edit an applied migration; add a new numbered file instead.

## 4. Auth settings (Dashboard → Authentication)
- **Providers → Email**: enabled. Turn **Confirm email** on if customers self-register; staff/agents are created by the Super Admin.
- **Password**: minimum length 10 or more; leaked-password protection on (Pro).
- **URL Configuration**: *Site URL* = `https://your-domain`; *Redirect URLs* = `https://your-domain/auth/callback`.
- **SMTP**: configure your own SMTP (e.g. Gmail Workspace, SendGrid) so password-reset emails are delivered reliably. Supabase's built-in mailer is rate-limited and for testing only.
- **Rate limits**: keep the defaults or tighten them.

## 5. Storage
Migrations create the buckets. Verify in Dashboard → Storage:

| Bucket | Public | Content |
|---|---|---|
| `product-images`, `site-assets` | yes | catalogue and website images (JPEG/PNG/WebP only, no SVG) |
| `payment-proofs`, `receipts`, `documents`, `expense-files`, `avatars`, `agent-uploads` | **no** | private; read through signed URLs after an RLS check |

If you see a private bucket marked *Public*, switch it off immediately.

## 6. Realtime
Migration 0017 adds the needed tables to the `supabase_realtime` publication. Check Dashboard → Database → Replication → `supabase_realtime`: `notifications, tracking_events, shipment_boxes, booking_requests, bookings, payments, payment_proof_submissions, orders, products, delivery_proofs, agent_collections, agent_messages, manifests, agent_notes`.
Realtime respects Row Level Security, so every portal receives only its own rows. `profiles`, `audit_logs`, `user_permissions` and bank details are intentionally **not** published.

## 7. First Super Admin (no demo accounts in production)
Run once from your own computer (never on the server, never in CI logs):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=<service-role-key> \
BHC_ADMIN_EMAIL=owner@yourcompany.com BHC_ADMIN_USERNAME=owner \
npm run create:superadmin
```
You are asked for the password at a hidden prompt (12+ characters, upper, lower, digit). Then sign in at `/en/office`.
**Do not run `npm run seed:dev` against production** — it also refuses when `NODE_ENV=production`. If you ever ran it on a database you now use for production, delete those accounts (haroon, superadmin, manager, staff, agent_pk/in/bd/all) from *Authentication → Users* first.

## 8. Staff and agents
- Staff (manager/staff): Admin → **Staff** → *Add* (needs the `staff.manage` permission — Super Admin only by default). They are asked to change the password at first login.
- Agents: Admin → **Agents** → *Add agent*, choose hubs (an agent only ever sees shipments of the hubs assigned), set permissions. Share the sign-in link `https://your-domain/en/agent-login` and the temporary password through a private channel.
- Agents can never create privileged accounts; this is enforced in the database, not just in the UI.

## 9. WhatsApp
- **Works out of the box:** click-to-chat (`wa.me`) buttons for customer support, booking confirmation, receipt sharing, tracking link, delivery notification and payment reminder. They open WhatsApp with a ready message in the staff member's own WhatsApp; **a person must press Send**. The system therefore never records a message as "sent" or "delivered".
- Company numbers are managed in Admin → Settings (fallback: `src/config/company.ts`): +973 3369 0224 and +973 3383 4625.
- **Automatic sending (not configured):** needs the WhatsApp Business Cloud API — a Meta Business account, a verified business phone number, a permanent access token, a phone-number ID and Meta-approved message templates (booking confirmed, shipment dispatched, delivered, payment reminder). Until these exist, nothing is sent automatically. When you have them, the integration point is a server route that calls Meta's `/{phone-number-id}/messages` endpoint using a server-side environment variable for the token.

## 10. Deploy to Vercel
1. Push the repository to GitHub (make sure `.env*` is not committed — `.gitignore` already excludes it).
2. Vercel → **Add New Project** → import the repo. Framework: Next.js (auto).
3. **Environment Variables** (Production): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` (= `https://your-domain`), optionally the two idle-minute variables. Do **not** set `ALLOW_DEV_*`.
4. Deploy. Open `https://<project>.vercel.app/api/health` → `{"status":"ok","configured":true}`.
5. **Domain**: Vercel → Settings → Domains → add your domain, create the DNS records Vercel shows (A/CNAME). HTTPS certificates are automatic; the app also sends HSTS.
6. Update Supabase *Site URL / Redirect URLs* to the final domain (section 4) and `NEXT_PUBLIC_SITE_URL`, then redeploy.

Security headers (CSP, HSTS, frame, nosniff, referrer, permissions) are set in `next.config.mjs`. If you add a third-party script/font/image host, add it to the CSP there.

## 11. Post-deployment smoke test (10 minutes)
1. `/en/home`, `/en/shop`, `/en/track`, `/en/book` load; switch to Urdu and Arabic (RTL).
2. Submit a test booking from the public form → the Super Admin sees the bell notification and the *Pending requests* badge **without refreshing**.
3. Approve it (assign hub + agent) → S.No + tracking number appear; print receipt and label (QR opens `/track`).
4. Sign in as the agent in another browser → the shipment is listed; change its status → admin timeline updates live.
5. Upload a payment proof from `/en/payment` → admin verifies → balance recalculates.
6. Admin → Reports → download Excel for *Daily bookings*; PDF via the Print/PDF bar on receipts and reports.
7. Delete the test records from the admin UI (cancel booking / reject request), not from SQL.

## 12. Known external dependencies (what is *not* done for you)
| Item | Status |
|---|---|
| Supabase project, SMTP, domain DNS | you create (steps above) |
| WhatsApp Business API automation | not configured — click-to-chat only |
| Online card payments | not integrated (bank transfer + proof flow, cash/agent collection) |
| Rate limiting at scale | app limiter is per server instance; add Vercel Firewall / Cloudflare rules or Turnstile for the public forms |
| Error monitoring | none built in; add Sentry or Vercel Observability if wanted |
