# Phase 4 — Agent Portal & International Hub Management

## Setup (existing Phase 3 database)
1. Apply `supabase/migrations/0016_phase4_agent_portal.sql` (`supabase db push`). It adds: `agent.*` permissions, hub notes, proof of delivery,
   agent collections, agent messages, manifest functions, the `agent-uploads` private bucket, and **removes the old direct-write policies for agents**.
2. Re-run `node scripts/seed-dev.mjs` on a *development* project only. Dev agents are now assigned to `PK-HUB`, `IN-HUB`, `BD-HUB` (created by migration 0011).
3. Open `/en/agent-login` (agents) — office staff keep using `/en/office`.

## How agents are created
There is **no public agent registration**. A Super Admin / user with `agents.manage` creates the account in *Admin → Agents*
(username, e-mail, temporary password, hub, permissions). The agent must change the temporary password at the first login.
Only the Super Admin can change an agent's `agent.*` permissions.

## Security model (summary)
* Every agent write is a `SECURITY DEFINER` function that checks, **inside the database**: the caller is an active agent → holds the specific `agent.*` permission → the booking/manifest belongs to one of the agent's hubs (`my_hub_ids()`) → writes an audit row.
* Agents have **no** direct INSERT/UPDATE/DELETE rights on bookings, boxes, tracking events, payments, customers, manifests, notes, proofs or collections (RLS select-only + no write policies).
* Reads are RLS-scoped: PK / IN / BD agents cannot see each other's bookings, manifests, notes, proofs, collections or messages. Super Admin / office see everything.
* Money: an agent's collection is `pending` until an office user with `payments.verify` + `payments.record` verifies it; only then a real payment (and receipt) is created.
* Uploaded photos/signatures live in the private `agent-uploads` bucket; links are short-lived signed URLs created on the server after authorisation. File type is checked by magic number.
* The service-role key is used only in server code after the caller is authorised, never in the browser.

## Test commands
```
bash tests/sql/rebuild.sh && psql -q -d bhc_test -f tests/sql/p3_sql.sql   # 67 checks
bash tests/sql/rebuild.sh && psql -q -d bhc_test -f tests/sql/p4_sql.sql   # 68 checks (hub isolation, permissions, POD, manifests, collections…)
npm run test:unit        # includes tests/agent-reports.test.ts
node scripts/check-i18n.mjs && npx tsc --noEmit && npx next lint
```
