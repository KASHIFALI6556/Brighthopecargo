# Phase 4 Checklist (Roman Urdu)

Legend: ✅ = is sandbox me test hua · 🟡 = code likely theek hai, lekin sirf aap real Supabase par chala kar confirm kar sakte hain.

## A. Setup (aap ko karna hai)
1. `supabase db push` — migration `0016_phase4_agent_portal.sql` apply karein.
2. Sirf DEV project par `node scripts/seed-dev.mjs` dobara chalayen (agents ab `PK-HUB / IN-HUB / BD-HUB` se judte hain).
3. `.env.local` me optional: `NEXT_PUBLIC_AGENT_IDLE_MINUTES=30`.
4. `npm run dev` → agents `/en/agent-login`, office `/en/office`.
5. Production se pehle: sab dev passwords badlein / dev accounts delete karein.

## B. Manual testing checklist (sab ko real login se karna hai)
| # | Test | Kya dekhna hai |
|---|------|----------------|
| 1 | Agent login (`agent_pk / agent123`) | Pehli dafa password change maangta hai; phir Agent dashboard khulta hai. Galat password 8 dafa → "too many attempts". |
| 2 | Office user se `/en/agent-login` | Login reject (Invalid credentials). Agent se `/en/office` bhi reject. |
| 3 | Admin → Agents → naya agent | Username, email, temp password, hub, address, photo, permissions. Naya agent login kar sake. Sirf Super Admin permissions badal sakta hai. |
| 4 | Hub reassign | Admin → Agent → hubs tick badlein → agent ko naye hub ki shipments dikhein, purane hub ki nahi. |
| 5 | Field Booking | Agent → Field Booking → form bharein → "Submitted for approval" + reference. List me "Pending approval". |
| 6 | Admin approval | Admin → Requests me "Agent submitted" badge + agent/hub + photos; Approve → Convert form me hub aur agent pehle se selected. Agent ko notification "Field booking approved". Reject par reason agent ko dikhe. |
| 7 | Shipment assign | Admin booking par agent/hub assign (ya All Hubs → Reassign) → agent ke My Shipments / Assigned Bookings me aaye. |
| 8 | Status update | Agent → shipment → Status (photo + note) → history me nayi entry; Admin booking timeline me; public `/en/track` par nazar aaye. History edit/delete ka button nahi. |
| 9 | Hub isolation | `agent_pk` se `agent_in` ki booking ka URL kholein → 404. Shipments list me sirf apna hub. Reports/Excel me sirf apna hub. |
| 10 | Manifest | Agent → Hub Manifest → Create → boxes add → ek remove → Dispatch. Dispatch ke baad add/remove/delete band; boxes "Dispatched" ho jayen. Print, PDF, Excel dono kaam karein. |
| 11 | Delivery proof | Shipment "Out for delivery" karein → Delivery Management → Record delivery (receiver, photo, signature, time) → POD number; booking "Delivered"; admin booking page par POD + photo/signature links. Dobara deliver nahi ho sakti. |
| 12 | Payment collection | Agent shipment → "Record a payment collection" → status Pending verification. Admin → Agent collections → Verify → asli Payment + receipt ban jaye, booking balance kam ho. Reject → agent ko reason. Agent confirmed record badal nahi sakta. |
| 13 | Hub notes | Agent note (category) → shipment aur admin booking par dikhe; admin ko notification (shipment_received ke siwa). |
| 14 | Messages | Agent → Internal Messages → bheje; admin Agent page → Messages me dikhe + reply; agent ko unread badge. |
| 15 | WhatsApp / receipt | Shipment page par customer / receiver / office 1 / office 2 / share tracking link buttons; receipt print (A4/thermal) apne hub ki booking ka. |
| 16 | Reports | Agent → Reports: 8 reports, date filter, Excel download, Print/PDF. Excel me sirf apna hub. |
| 17 | Super Admin All Hubs | `superadmin` → Admin → Hubs → "All hubs preview": chart + hub table, hub select karein (agents, shipments, manifests, pending tasks), shipment reassign. Manager/staff ko redirect; agent ko page hi nahi. |
| 18 | Inactive agent | Admin se agent deactivate → uski existing session ke agle request par bhi kuch nahi chalna chahiye (DB function reject karta hai). |
| 19 | Audit | Admin → Audit logs me AGENT_LOGIN, AGENT_STATUS, AGENT_DELIVERY, AGENT_COLLECTION, MANIFEST_*, HUB_NOTE, COLLECTION_VERIFIED, agent.update dikhein. |

## C. Jo sandbox me TEST hua ✅
* SQL (Postgres 16): Phase 3 = **67/67**, Phase 4 = **68/68** pass: hub isolation (PK vs IN), permission overrides, inactive agent block, field booking validation, status update own-hub only, history immutability, direct-write blocked (bookings/payments/tracking/POD/collections), POD (ek hi dafa, immutable), manifests (add/remove/dispatch/delete rules), collection verify → real payment, agent messages, customer/anon blocked.
* `npm run test:unit` **37/37** (nayay: agent report grouping/totals).
* `tsc` clean · `next lint` 0 errors · i18n check OK (1237 keys × 3 languages) · `next build` OK (naye routes: agent-login, agent/*, admin/hubs, all-hubs, manifests, agent-collections, 2 Excel APIs).
* `next start` smoke: agent-login (en/ur/ar) 200, protected pages login par redirect, API routes bina session 401, service-role key browser bundles me nahi.

## D. Jo sandbox me TEST NAHI ho saka 🟡 (sach batana zaroori hai)
* Asli Supabase Auth/REST/Storage is sandbox me nahi chal sakta (PostgREST download block hai) — is liye agent/admin screens ko asli login ke saath, form submit, photo/signature upload, signed URLs, Excel/PDF file output **maine browser me nahi chalaye**. Upar B checklist ye hi kaam karti hai.
* Report paging 1000 rows se upar real PostgREST par; notification sound; Arabic/Urdu RTL ki visual jaanch.

## E. Phase 3 ka ek bug jo is dauran mila aur fix kiya
Admin screens me kai dynamic labels (`a.state.*`, `a.box.*`, `a.pay.unpaid/paid…`, `a.bk.col.*` table headers, `a.method.card/cheque`) dictionary me the hi nahi — screen par raw key nazar aati. Ab sab keys en/ar/ur me add hain, aur "received_at_hub" tracking label bhi.

## F. Assumptions / limits
* Agent registration public nahi — sirf Super Admin / `agents.manage` banata hai (spec ke mutabiq).
* Agent sirf `received_at_hub … on_hold` status set kar sakta hai; "Delivered" sirf POD form se; "Cancelled" aur "Booking confirmed" office ke liye.
* Agent ki status note public tracking par dikhti hai (UI me warning di hai).
* Manifest ka destination hub optional hai; ek box ek waqt me ek hi live manifest me ho sakta hai.
* Booking ka hub badalne par pehle se draft manifest me maujood box wahan rehta hai (Super Admin ko manifest saaf karna hoga).
* Agent translation: nav/login/KPI/status Arabic+Urdu me; baqi agent screens abhi English fallback.
* Phase 5 shuru nahi kiya gaya.
