# Phase 5 — Final testing report

Date: 2026-12-12. Be aware of what this report **is and is not**: the tests below ran in a sandbox that has a real PostgreSQL 16 with all 17 migrations applied, Node and a production `next build`, but **no Supabase API stack (PostgREST / GoTrue / Storage / Realtime), no browser against a live backend, and no internet access to Supabase**. Everything marked *not tested here* must be run once against your real Supabase project using the smoke test in `docs/DEPLOYMENT.md` §11.

## 1. What was executed and the results

| Check | Command | Result |
|---|---|---|
| Phase 3 database tests (permissions, bookings, payments, orders, RLS) | `psql -f tests/sql/p3_sql.sql` on a freshly rebuilt DB | **67 / 67 pass** |
| Phase 4 database tests (agent hubs, status, POD, collections, manifests, messages) | `tests/sql/p4_sql.sql` | **68 / 68 pass** |
| Phase 5 end-to-end workflow + security tests | `tests/sql/p5_sql.sql` | **92 / 92 pass** |
| Unit tests (reports paging/mapping, WhatsApp builders, notification text, agent reports, validation…) | `npm run test:unit` | **49 / 49 pass** |
| TypeScript | `npx tsc --noEmit` | clean |
| Lint | `npx next lint` | 0 errors (only `<img>` performance warnings) |
| i18n completeness (EN / AR / UR) | `node scripts/check-i18n.mjs` | OK — 1288 keys × 3 languages |
| Production build | `next build` | see §4 |
| HTTP smoke on `next start` | curl | see §4 |

## 2. Business workflows (executed against real tables, `tests/sql/p5_sql.sql`)
The tests call the same SECURITY DEFINER functions and use the same roles/RLS the app uses (`set role authenticated` + JWT `sub`), not mocked front-end data.

| # | Workflow | Verified |
|---|---|---|
| T1 | Customer booking → admin notified (each office user once) → manager approves → S.No, tracking number, unique box tracking numbers, totals incl. VAT → assigned agent notified → reassignment notifies old and new agent, re-assignment is de-duplicated | yes |
| T2 | Agent status update → box status, public tracking events and history written → office dispatch/arrive/out-for-delivery → customer (with account) notified **exactly once per status** even when the update is repeated → agent gets booking-update and delivery-task notifications | yes |
| T3 | Bank-transfer proof submitted → admin notified → verified → payment row, `amount_paid`, `payment_status` and outstanding balance recalculated (partial, then fully paid) → customer notified; double-verify and agent-verify refused | yes |
| T4 | Admin adds product → anonymous visitor sees it (inactive products hidden) → order created, stock decremented → admin notified | yes (DB level) |
| T5 | Agent delivery with proof of delivery → booking Delivered with timestamp → customer timeline event → customer + admin notified → POD immutable | yes |
| T6 | Report figures equal the ledger (revenue, delivered count, payments = paid) | yes (SQL) — the Excel/PDF *files* were not generated here |
| T7 | Super Admin sees all hubs, filters PK / IN hub bookings, sees agent performance | yes (SQL) |

## 3. Security audit (direct-API style attacks)
PostgREST executes requests as the Postgres role `authenticated`/`anon` with the JWT claims, and RLS decides what is visible. The tests reproduce exactly that with `set role` + `request.jwt.claim.sub`; **real HTTP calls to PostgREST were not possible in the sandbox** (the PostgREST binary could not be obtained), so the database-level proof stands in for it.

Confirmed rejected/hidden: an India agent reading or updating a Pakistan booking, its boxes, payments, customers, POD and tracking events; changing its status or delivering it; verifying payments; reading audit logs or other users' notifications; forging notifications; self-promoting its role; calling internal notification functions. Customers see only their own bookings/notifications. Staff cannot self-promote or read audit logs. Anonymous users have no table access except public catalogue/reference data, have no write grants anywhere, cannot call mutating functions, and cannot read private storage buckets. Every `public` table has RLS enabled; every SECURITY DEFINER function pins `search_path`.

**Findings fixed in Phase 5**
| Severity | Finding | Fix |
|---|---|---|
| Medium | Anonymous users could call code generators (`gen_code`, `gen_tracking_number`, `gen_request_ref`, `_vat_number`) via `/rest/v1/rpc` (burn sequence numbers) and the payment-recalculation helpers `refresh_booking_payment/refresh_order_payment` (PostgreSQL grants EXECUTE to PUBLIC by default) | revoked from PUBLIC/anon (migration 0017) |
| Medium | Public bucket `site-assets` allowed `image/svg+xml` (SVG can carry script) | SVG removed from allowed types |
| Medium | Customer `/login` and forgot-password had no brute-force protection (office and agent login already had) | 8 failures / 15 min lockout per identifier (stored in `login_history`) + per-IP burst limit; reset-email flood limit |
| Low | No Content-Security-Policy | CSP + COOP headers added (`next.config.mjs`) |
| Low | No safe way to create the first production Super Admin without demo seed accounts | `npm run create:superadmin` (hidden prompt, no secret in source) |
| Info | Public tracking auto-refresh could trip the tracking rate limit | limit raised to 150 / 10 min per IP, poll every 30 s |

No critical or high-severity issues were found in the database layer. Secret scan: no keys, JWTs or service-role values in source; demo passwords exist only in `scripts/dev-accounts.mjs` (dev seed; refuses to run in production and forces a password change).

## 4. Build and smoke test
See the end of this file (section 7) — filled in after the final build.

## 5. NOT tested here — must be checked on your real project
1. Real sign-in/sign-out, password reset e-mail delivery, session expiry in a browser.
2. **Realtime in a browser**: the publication is verified in the database and the client code compiles, but websocket delivery (bell sound, toast, live list refresh, reconnect after network loss) needs a live Supabase Realtime server.
3. Form submissions through the UI, photo/signature upload to Storage, signed URLs.
4. Excel/PDF *files* produced from live data (Excel logic is unit-tested with a fake client, including paging beyond 1000 rows; PDF uses the browser print/`jsPDF` path).
5. Visual checks: RTL layout, Nastaliq/Naskh font rendering, mobile/tablet layouts, print layouts, QR scanning.
6. WhatsApp: links open WhatsApp correctly on a phone (format validated by unit tests only).
7. Load/performance with thousands of records (indexes were added; lists are paginated or limited).

## 6. Limitations to know
- Customers do not have a self-service dashboard; they follow shipments on the public Track page (which refreshes itself every 30 s while open) and receive WhatsApp messages sent by staff. Customer *in-app* notifications are generated for customers who have an online account, but there is no customer inbox screen yet.
- WhatsApp messages are click-to-chat only (a person presses Send); no automatic sending/delivery status without the WhatsApp Business API.
- The in-memory rate limiter is per server instance; add Vercel Firewall/Cloudflare rules for production-scale protection.
- The language switch reloads the page; the public booking form, payment-proof form and cart keep their data (saved locally), unsaved admin forms do not.
- Notifications are stored in English by the database and translated in the browser by notification type; unknown/custom types show the stored English text.

## 7. Final build and HTTP smoke results
- `next build` (production, dummy Supabase env): **succeeded**; all routes compile, including the new `api/admin/reports` list exports and portal `error.tsx` / `loading.tsx` boundaries. (During static generation the build logs `fetch failed` for catalogue data because the dummy Supabase URL is unreachable; the pages fall back to empty content by design.)
- `next start` + curl: `/en|ur|ar/home`, `/en/shop`, `/en/track`, `/en/book`, `/en/agent-login`, `/en/office`, `/en/login`, `/api/health` → **200**; `/en/agent`, `/en/admin`, `/en/admin/notifications` → **307** (redirect to sign-in); `/api/admin/notifications`, `/api/admin/reports/customers-list`, `/api/agent/reports/delivered` → **401** without a session.
- Response headers include `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`; Arabic pages render `dir="rtl"`; the Naskh/Nastaliq font files are in the build output; the service-role key does not appear anywhere in `.next/static`.

## 8. Post-delivery finding (found by real use, fixed)
While testing Phase 4 on a real Supabase project the agent dashboard showed "Something went wrong": the `agent_dashboard()` function hit Supabase's statement timeout (error 57014). Cause: it counted tracking events through nested row-level security once per event and once per day (14x). Reproduced in the sandbox with 3,500 events: **50 s before, 0.03 s after**. The fix (one pass, same hub scoping, `_dash_visible()` helper, anonymous callers still blocked) is included at the end of migration 0017 and as `docs/HOTFIX_agent_dashboard.sql` for databases that are still on Phase 4. This was missed by the earlier tests because they used small data sets: performance with realistic volumes must be re-checked on the real project.

## 9. Second post-delivery finding (found by real use, fixed in migration 0018)
Public tracking showed one timeline line per box per update (a 100-box booking could show 700 lines). `0018_track_timeline_grouping.sql` groups identical updates (same text, place and minute) into one line. Also found while testing: old demo hubs (PK-KHI etc.) stayed active and appeared in the convert-booking hub dropdown; deactivate them before real use (see docs/DEPLOYMENT.md). Manually verified on a real Supabase project: agent dashboard, hub isolation (agent_pk sees Pakistan only, agent_in sees nothing), Received-at-Hub update and public tracking.

## 10. Third post-delivery finding (found by real use, fixed)
The admin booking page (and *All hubs* agent list) returned a 404 / error: "Could not find a relationship between 'bookings' and 'profiles' (PGRST200)". `bookings.agent_id` and `agent_hubs.agent_id` point to `agents`, not `profiles`, so the embed must go through `agents(profiles(...))`. SQL tests cannot see this class of bug because they do not run PostgREST; it only shows on a real Supabase project. Fixed in `src/lib/admin/booking-doc.ts` and `admin/all-hubs/page.tsx`. Lesson: embedded-relationship queries need a live test; the manual test plan now includes opening a booking that has an agent assigned.

## 11. Change request: no phone numbers on the public site
Public pages (floating buttons, footer, contact page, booking confirmation, JSON-LD) now show WhatsApp as buttons labelled "Customer Service 1/2" instead of printing the numbers. Limits: the button link (wa.me/<number>) still contains the number, so a technical visitor can find it; this hides it from normal viewing and scraping of page text, it cannot make a click-to-chat number secret. Receipts and invoices still print the company contact details.
