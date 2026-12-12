# Bright Hope Cargo — Phase 1 Foundation

Next.js 14 (App Router) · TypeScript · Tailwind · Supabase (Postgres, Auth, Storage, Realtime) · Lucide · Recharts.
Languages: English, اردو, العربية (RTL/LTR). Portals: public site, Admin (`/admin`), Agent (`/agent`).

## 1. Setup

```bash
npm install
cp .env.example .env.local        # fill in your Supabase URL, anon key, service-role key
```

### Database (pick one)
**Supabase CLI** (recommended): `supabase init && supabase link --project-ref <ref> && supabase db push`
**SQL editor**: run `supabase/migrations/0001…0005` in order.

| File | Purpose |
|---|---|
| 0001_schema.sql | 34 tables, enums, keys, indexes, number generators (booking/tracking/etc.) |
| 0002_functions_triggers.sql | role helpers, `updated_at`, new-user→profile, privilege-escalation guard, audit triggers, public `track_shipment()` |
| 0003_rls.sql | Row Level Security on every table; agents confined to assigned hubs |
| 0004_storage.sql | Buckets + storage policies (Supabase only) |
| 0005_reference_data.sql | Roles, permissions, destinations, placeholder services, company settings, bank account |

### Auth settings (Supabase dashboard → Authentication)
- Site URL = `NEXT_PUBLIC_SITE_URL`; add `<site>/auth/callback` to Redirect URLs (password reset).
- Enable email confirmations and a strong minimum password length for production.

### Development accounts (dev database ONLY)
```bash
# .env.local:  ALLOW_DEV_SEED=true   (and ALLOW_REMOTE_DEV_SEED=true only for a throwaway cloud project)
npm run seed:dev
```
Accounts and passwords live only in `scripts/dev-accounts.mjs`. All are flagged **must change password** and are
refused in production. Some demo passwords (e.g. `1234`) are shorter than Supabase's default minimum — lower the minimum
for the dev project temporarily or the seed will tell you which account was rejected.

## 2. Run
```bash
npm run dev          # http://localhost:3000  (redirects to /en)
npm run typecheck && npm run build
```

## 3. Architecture
```
src/app/[locale]/(public)   public website          src/lib/supabase/{client,server,admin}.ts
src/app/[locale]/admin      Super Admin/Manager/Staff   src/lib/auth/{session,permissions}.ts
src/app/[locale]/agent      Agent portal            src/lib/i18n/**  (dictionaries/en|ur|ar.json)
src/app/api                 API (use withAuth())    src/components/{ui,layout}
```
- **Authorisation is server-side**: `requireRole()` in portal layouts/pages, `withAuth()` for API routes, RLS in the database. Middleware only refreshes the session and requires sign-in.
- **Service-role key** is imported only by `lib/supabase/admin.ts` (`server-only`) — the build fails if client code imports it.
- **i18n**: add keys to all three JSON dictionaries; server: `const t = await getT(locale)`; client: `const { t } = useI18n()`. Use logical Tailwind classes (`ms-`, `pe-`, `text-start`) so RTL works automatically.

## 4. Before production
- [ ] Run **no** seed script; delete any dev accounts; rotate keys if they were ever shared.
- [ ] Create the real Super Admin in Supabase Auth, then set `profiles.role_id` to `super_admin` via SQL editor.
- [ ] Confirm the service list in `0005_reference_data.sql` / company settings.
- [ ] - [x] Logo installed (public/brand/logo.png).


---

# Phase 2 — Public customer website

## Upgrading an existing Phase 1 database
Run these three files **in order** in the Supabase SQL editor (do NOT re-run 0001–0005):
`supabase/migrations/0006_phase2_public_site.sql` → `0007_phase2_functions.sql` → `0008_phase2_seed.sql`.
Existing data is kept. 0008 is safe to run again. Then `npm install` (new test tooling) and `npm run dev`.

## Routes
| Route | What |
|---|---|
| `/` → `/en` | Intro page with **OPEN WEBSITE** button (no login anywhere on the public site) |
| `/home` | Home with the large **TRACK YOUR CARGO** box |
| `/track` | Tracking (S.No, Tracking No. or Reference No.) |
| `/items` → `/cart` → `/book` | Cargo catalogue → cart → single-page booking form |
| `/shop` | Products + packing add-ons (admin-managed rows in `products`) |
| `/how-it-works` `/services` `/destinations` `/about` | Content pages (services/destinations come from the database) |
| `/payment` | Bank details (from `bank_accounts`) + payment-proof upload |
| `/contact` | Contact details + message form |
| `/admin/requests` `/admin/payment-proofs` `/admin/messages` | Staff inbox (Pending Requests etc.) |

## Where the data lives (edit in the Supabase Table Editor until the Phase 3 admin UI)
`destinations` (+`accepts_bookings`), `cities`, `box_sizes`, `shipping_modes`, `cargo_item_categories`, `cargo_items`,
`services` (`kind='packing'` + `show_in_cart` = cart add-ons), `products` + `product_images` (bucket `product-images`),
`bank_accounts`, `company_settings` (`shop_sales_enabled`).

## Tests
```bash
npm run test:unit      # cart maths + validation rules (no services needed)
npm run i18n:check     # EN/UR/AR have identical keys; every key used in code exists
npm run typecheck && npm run lint
npm run test:ui        # DOM tests; needs the app running (`npm run build && npm start`) against a dev database
```
`test:ui` writes real rows (requests, contact messages) to whatever database `.env.local` points at — use a development project.

## Security notes
- Public forms never touch tables directly: they call `/api/*`, which validates (zod), rate-limits per IP, drops honeypot bots, then calls
  service-role-only SQL functions. Prices and item names are always re-read from the database, never trusted from the browser.
- Uploaded proofs: type decided by file *content*, max 5 MB, stored in the private `payment-proofs` bucket, status always **Pending Verification**.
- Tracking returns masked names and never phone, CPR or address. The in-memory rate limiter is per server instance: add a WAF / Turnstile before launch.
- Live/private Supabase calls bypass Next.js's data cache (`lib/supabase/no-store.ts`) — keep it that way.


---

# Phase 3 — Office management system (Super Admin / Manager / Staff / Agent)

## Upgrading an existing Phase 2 database
Run, in order, in the Supabase SQL editor (or `supabase db push`):
`0009_phase3_schema.sql` → `0010_phase3_functions.sql` → `0011_phase3_orders_hubs.sql` → `0012_phase3_finance.sql` → `0013_phase3_views.sql` → `0014_phase3_shop_price.sql` → `0015_phase3_cms.sql`.
Then `npm install` (adds exceljs, qrcode, html2canvas, jspdf) and add the two new variables from `.env.example`.

## Where things are
- Office login: `/{locale}/office` (separate from the customer/agent login). Lock System, idle lock, login history.
- Everything under `/{locale}/admin/*`. Every page calls `requireOffice(locale, ...permissions)`; every write is a SECURITY DEFINER SQL function or an RLS-checked table write, so the database enforces the rules even if a page is bypassed.
- `SUPABASE_SERVICE_ROLE_KEY` is used only by server code (`lib/supabase/admin.ts`, marked `server-only`): creating/resetting accounts, settings writes, logo upload, audit entries.
- Reports: `/admin/reports` (12 reports). Excel export is `/api/admin/reports/{slug}`; PDF is produced in the browser; Print uses the browser.

## Demo accounts (development only)
`npm run seed:dev` creates the demo accounts listed in `scripts/dev-accounts.mjs`, each forced to change its password at first login. They must not exist in production; the seed script refuses to run when `NODE_ENV=production`. For a real go-live create the first Super Admin in the Supabase dashboard, set its role in `profiles`, then create everyone else from **Staff Management** / **Agents**.

## Phase 4 — Agent portal
See [docs/PHASE4.md](docs/PHASE4.md). Agent login: `/{locale}/agent-login`; admin: Hubs, All Hubs preview (Super Admin), Manifests, Agent collections.

## Known limits
- The admin UI is translated in English; Arabic and Urdu show English for the long admin-only labels (navigation, login, lock screen, KPIs and charts are translated).
- The notification bell polls every 10 s (it does not use Supabase Realtime).
- PDFs of receipts and reports are rendered in the browser from the on-screen page.

## Phase 5 — Final integration & production
Real-time sync, notification centre, WhatsApp click-to-chat, more Excel exports, security hardening (CSP, lockouts, RLS attack tests), bundled Urdu/Arabic fonts and the production guides.
- Start here: `docs/PHASE5.md` (what changed + honest completion checklist)
- Go live: `docs/DEPLOYMENT.md` · Backups: `docs/BACKUP.md` · What was tested: `docs/TESTING_REPORT.md`
- Upgrade an existing Phase 4 database by applying `supabase/migrations/0017_phase5_realtime_notifications.sql` (additive; no data is removed).
- Tests: `npm run test:unit`; database suites `bash tests/sql/rebuild.sh && psql -d bhc_test -f tests/sql/p5_sql.sql` (also `p3_sql.sql`, `p4_sql.sql`, each on a freshly rebuilt DB).
- First production admin: `npm run create:superadmin` (never use `seed:dev` in production).
