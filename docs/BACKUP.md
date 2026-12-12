# Backup, restore and migration guide

**Golden rule:** never run destructive SQL (`drop`, `truncate`, `delete` without a `where`) on production, and never test against production data. Cancel/void through the admin UI so the audit log and ledger stay consistent.

## 1. Database backups
**Automatic (Supabase Pro):** Dashboard → Database → Backups: daily backups kept 7 days; enable *Point-in-Time Recovery* for restoring to any second.
**Free plan:** there are no managed backups — take manual dumps (below) at least daily.

### Manual logical backup
Get the connection string from Dashboard → Connect → *Session pooler* (replace `[PASSWORD]`).
```bash
# schema + data of the app tables, plain SQL, compressed
pg_dump "postgresql://postgres.<ref>:[PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres" \
  --schema=public --no-owner --no-privileges -Fc -f bhc-$(date +%F).dump

# or with the Supabase CLI
npx supabase db dump --linked -f bhc-schema.sql                 # schema
npx supabase db dump --linked --data-only -f bhc-data.sql       # data
```
Store dumps off-site (encrypted cloud drive); keep daily for 14 days and monthly for a year. The `auth` schema (user accounts) is included with `--schema=auth` — back it up too if you need to restore logins.

## 2. Restore
**Always restore into a NEW empty Supabase project first, verify, then switch the app to it** — never restore over a live production database.
```bash
pg_restore --no-owner --no-privileges -d "<new-project-connection-string>" bhc-2026-12-12.dump
```
Then: re-apply any migration newer than the dump (`npx supabase db push`), check the storage buckets (section 3), update the three environment variables on Vercel, redeploy, run the smoke test in DEPLOYMENT.md §11.
For small mistakes use PITR to a moment just before the mistake into a *new* project and copy the affected rows back with SQL.

## 3. Storage backup
Files (payment proofs, receipts, delivery photos, signatures, product images) are **not** inside the database dump.
- Use the Supabase CLI or any S3 client: Dashboard → Storage → *S3 connection* gives an S3-compatible endpoint and keys. Example with `rclone`/`aws s3 sync s3://<bucket> ./backup/<bucket>` for each bucket: `payment-proofs, receipts, documents, expense-files, agent-uploads, avatars, product-images, site-assets`.
- Restore with the reverse `sync` into the same bucket names. File paths are stored in the database, so keep the same object names.

## 4. Migrations (schema changes)
1. Write a new file `supabase/migrations/00NN_description.sql`; make it **additive** (`create … if not exists`, `alter table … add column`). Avoid dropping columns/tables; if unavoidable, deprecate first and drop in a later release after a backup.
2. Test on a *copy*: create a throwaway Supabase project (or local `supabase start`), restore last night's dump, apply the migration, run the app.
3. Take a manual dump immediately before applying to production, then `npx supabase db push`.
4. Run the SQL test suites against a scratch database (never production): `bash tests/sql/rebuild.sh` then `psql -f tests/sql/p3_sql.sql`, `p4_sql.sql`, `p5_sql.sql`.

## 5. Integrity checks to run after a restore
```sql
-- every booking total equals its payments (no drift)
select b.booking_number, b.amount_paid,
       greatest(coalesce(sum(p.amount) filter (where p.kind='payment' and p.status='paid'),0) - coalesce(sum(p.amount) filter (where p.kind='refund'),0), 0) as ledger
from bookings b left join payments p on p.booking_id = b.id
group by b.id
having abs(b.amount_paid - greatest(coalesce(sum(p.amount) filter (where p.kind='payment' and p.status='paid'),0) - coalesce(sum(p.amount) filter (where p.kind='refund'),0), 0)) > 0.0005;   -- expect 0 rows
-- boxes without a booking, bookings without boxes
select count(*) from shipment_boxes sb left join bookings b on b.id=sb.booking_id where b.id is null;   -- 0
select count(*) from bookings b where not exists (select 1 from shipment_boxes where booking_id=b.id) and status<>'cancelled';   -- 0
-- duplicate tracking numbers (unique constraint should make this impossible)
select tracking_number, count(*) from shipment_boxes group by 1 having count(*)>1;   -- 0 rows
```
(Run them in the Supabase SQL editor as the `postgres` role.)

## 6. Disaster checklist
1. Stop writes (put the site behind a maintenance page or pause the Vercel deployment).
2. Restore to a new project (section 2) and verify (section 5).
3. Rotate the service-role key and database password if compromise is possible (Dashboard → Settings → API / Database) and update Vercel.
4. Force sign-out of all users (Dashboard → Authentication → Users, or rotate the JWT secret) and ask staff to reset passwords.
5. Review `audit_logs` (Admin → Audit) for the incident window.
