# Phase 5 — Final integration, real-time sync, security and deployment

Companion documents: `DEPLOYMENT.md` (go-live), `BACKUP.md` (backup/restore/migrations), `TESTING_REPORT.md` (what was tested and what was not).

## What Phase 5 added
- **Real-time sync** (`migration 0017`, `src/lib/realtime/use-realtime-refresh.ts`, `components/admin/live-refresh.tsx`): the admin and agent portals subscribe (RLS-filtered) to bookings, requests, payments, proofs, orders, products, tracking events, POD, collections, messages and manifests, and refresh the page content automatically (events are coalesced, refreshed again after a reconnect, when the tab becomes visible or the network returns).
- **Notification centre**: bell with unread count, popup toast, sound (with mute), mark one/all read, history page, instant delivery by Realtime INSERT with a 45 s polling safety net, duplicate suppression (`dedupe_key` unique per user + client-side id set). Texts are shown in the viewer's language.
  - Admin: new booking, pending approval (field bookings), payment proof, product order, delivery, agent activity, agent booking, messages, collections.
  - Agent: shipment assigned / reassigned, delivery task, booking updates by the office, office messages, field booking approved/rejected, collection verified/rejected.
  - Customer (accounts): booking received, confirmed, dispatched, arrived, out for delivery, delivered, payment verified/rejected.
- **Public tracking** refreshes itself every 30 s while open (anonymous visitors cannot use Realtime on raw tables, by design).
- **WhatsApp** (`src/lib/whatsapp.ts`, `components/admin/whatsapp-menu.tsx`): customer support, booking confirmation, receipt, tracking link, delivery notification, payment reminder in EN/AR/UR; invalid numbers are refused; the UI says nothing is sent until you press Send.
- **Labels** now carry the logo, S.No, tracking number, sender, receiver, destination, box x/y, weight and a QR to the public tracking page.
- **Excel exports**: added customers, products, shipments (boxes) and agents lists (the existing reports already cover bookings, daily/monthly, collections/payments, agent performance, outstanding, products, expenses, P&L; hub manifests export from Admin → Manifests). Paging removes the 1000-row cap (200k rows ceiling).
- **Security**: CSP + COOP, customer-login lockout, reset flood limit, revoked anonymous execution of internal functions, SVG removed from the public bucket, production Super Admin bootstrap script, storage/RLS attack tests.
- **Fonts**: Noto Naskh Arabic and Noto Nastaliq Urdu are bundled (no external font host, CSP-compatible).
- **UX/performance**: portal error boundaries, loading skeletons, 20 additional indexes (foreign keys used by RLS and list screens), product changes refresh every language's shop immediately.
- **Tests**: `tests/sql/p5_sql.sql` (92), unit tests for reports, WhatsApp and notification text.

## Completion checklist (honest status)
Legend: ✅ verified by automated tests here · 🟦 implemented and compiled/built, needs one live check on Supabase (see TESTING_REPORT §5) · ⚠️ limitation

| # | Item | Status |
|---|---|---|
| 1 | Public website | 🟦 (build + HTTP 200 smoke) |
| 2 | Shipment tracking (public) | ✅ DB lookup + 🟦 UI, auto-refresh |
| 3 | Booking form | 🟦 (DB function ✅) |
| 4 | Product catalogue | ✅ visibility rules + 🟦 UI |
| 5 | Cart / order | ✅ create_order, stock, totals + 🟦 UI |
| 6 | Product management | ✅ DB + 🟦 UI (shop revalidated for all languages) |
| 7 | Admin login | 🟦 (lockout logic in code; HTTP gate ✅) |
| 8 | Admin dashboard | 🟦 |
| 9 | Pending requests (live) | ✅ DB notification + 🟦 Realtime/browser |
| 10 | Booking approval → S.No + tracking | ✅ |
| 11 | Receipt generation / printing | 🟦 |
| 12 | Payments & balances | ✅ |
| 13 | Bank transfer proof & verification | ✅ (upload route 🟦) |
| 14 | Customer database | ✅ RLS + 🟦 UI |
| 15 | Staff management | ✅ permissions + 🟦 UI |
| 16 | Agent login | 🟦 (lockout, role check in code; HTTP gate ✅) |
| 17 | Agent dashboard | ✅ `agent_dashboard()` scoped + 🟦 UI |
| 18 | Hub-wise access | ✅ cross-hub attacks rejected |
| 19 | Agent field bookings | ✅ |
| 20 | Agent status updates | ✅ |
| 21 | Delivery proof (POD) | ✅ DB, immutable + 🟦 photo/signature upload |
| 22 | Manifest export | 🟦 (DB ✅, Excel route auth ✅ 401) |
| 23 | Real-time synchronisation | ✅ publication + notifications; 🟦 websocket delivery |
| 24 | WhatsApp | ✅ link builders; ⚠️ no Business API (click-to-chat only) |
| 25 | QR / labels | 🟦 (QR generated server-side; scan on a phone) |
| 26 | Excel exports | ✅ logic unit-tested; 🟦 file download |
| 27 | PDF exports | 🟦 (browser jsPDF/print) |
| 28 | English / Urdu / Arabic | ✅ 1288 keys complete; 🟦 visual check |
| 29 | RTL | 🟦 |
| 30 | Security / RLS | ✅ 227 SQL checks (67 + 68 + 92) |
| 31 | Mobile responsive | 🟦 |
| 32 | No major console errors | 🟦 (cannot run a browser against a live backend here) |
| 33 | No non-functional buttons | 🟦 every action is wired to a server action/route that builds; confirm in the smoke test |
| 34 | Production configuration documented | ✅ |
| 35 | Backup / restore documented | ✅ |
| 36 | Demo accounts excluded from production | ✅ (seed refuses in production; use `create:superadmin`) |

## Remaining configuration (cannot be done from code)
1. Create the Supabase project, run migrations, set Auth URLs and SMTP, create the first Super Admin (DEPLOYMENT §2–7).
2. Set the four environment variables on the host and connect the domain.
3. (Optional) WhatsApp Business Cloud API credentials and approved templates for automatic messages.
4. (Optional) Firewall/Turnstile rules for the public forms; error monitoring.
5. Run the 10-minute smoke test (DEPLOYMENT §11) and keep the result.
