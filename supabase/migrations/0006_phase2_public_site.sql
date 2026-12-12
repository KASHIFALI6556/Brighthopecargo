-- =====================================================================
-- PHASE 2 — public website: catalog, booking requests, tracking, payment-proof intake, contact
-- Additive only: nothing from Phase 1 is dropped or renamed.
-- =====================================================================

-- ---------- Existing tables: small additions --------------------------------
alter table public.destinations add column if not exists accepts_bookings boolean not null default false;
alter table public.destinations add column if not exists show_public boolean not null default true;
alter table public.destinations add column if not exists description_en text;
alter table public.destinations add column if not exists description_ar text;
alter table public.destinations add column if not exists description_ur text;

alter table public.services add column if not exists kind text not null default 'service' check (kind in ('service','packing'));
alter table public.services add column if not exists show_in_cart boolean not null default false;   -- offered as an optional add-on in the cart
alter table public.services add column if not exists price numeric(12,3) check (price is null or price >= 0);

alter table public.products alter column price drop not null;           -- "price, if configured"
alter table public.bookings add column if not exists estimated_delivery_date date;

-- ---------- Manageable option lists ----------------------------------------
create table public.box_sizes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]+$'),
  name_en text not null, name_ar text, name_ur text,
  description text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.shipping_modes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]+$'),
  name_en text not null, name_ar text, name_ur text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- ---------- Cargo-contents catalogue (what customers PUT IN a box; not products we sell) ----
create table public.cargo_item_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en text not null, name_ar text, name_ur text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.cargo_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.cargo_item_categories(id) on delete restrict,
  name_en text not null, name_ar text, name_ur text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (category_id, name_en)
);
create index on public.cargo_items (category_id, sort_order);

-- ---------- Booking requests: full form ------------------------------------
create or replace function public.gen_request_ref()
returns text language sql security definer set search_path = '' as $$
  -- RQ-26-000123-7F2A : sequential part for staff + random part so references can't be walked
  select public.gen_code('RQ', 'public.request_number_seq') || '-' || upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 4))
$$;
alter table public.booking_requests alter column request_number set default public.gen_request_ref();

alter table public.booking_requests
  add column if not exists idempotency_key uuid unique,
  add column if not exists language char(2) check (language in ('en','ur','ar')),
  add column if not exists sender_name text, add column if not exists sender_phone text,
  add column if not exists sender_cpr text, add column if not exists sender_address text,
  add column if not exists sender_country text, add column if not exists sender_email citext,
  add column if not exists receiver_name text, add column if not exists receiver_phone text,
  add column if not exists receiver_address text, add column if not exists receiver_city text,
  add column if not exists receiver_village text, add column if not exists receiver_district text,
  add column if not exists receiver_landmark text, add column if not exists receiver_police_station text,
  add column if not exists destination_city_id uuid references public.cities(id) on delete set null,
  add column if not exists destination_city_text text,
  add column if not exists box_count int check (box_count is null or box_count between 1 and 500),
  add column if not exists total_weight_kg numeric(10,3) check (total_weight_kg is null or total_weight_kg > 0),
  add column if not exists box_size_id uuid references public.box_sizes(id) on delete set null,
  add column if not exists shipping_mode_id uuid references public.shipping_modes(id) on delete set null,
  add column if not exists special_instructions text,
  add column if not exists order_id uuid references public.orders(id) on delete set null;
create index if not exists booking_requests_sender_phone_idx on public.booking_requests (sender_phone, created_at desc);

create table public.booking_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.booking_requests(id) on delete cascade,
  item_type text not null check (item_type in ('cargo','custom','product','packing')),
  ref_id uuid,                                   -- cargo_items.id / products.id / services.id (null for custom)
  category text,
  name text not null,                            -- snapshot (English) so history survives catalogue edits
  quantity int not null check (quantity between 1 and 9999),
  unit_price numeric(12,3) check (unit_price is null or unit_price >= 0),
  notes text check (notes is null or length(notes) <= 300),
  created_at timestamptz not null default now()
);
create index on public.booking_request_items (request_id);

-- ---------- Payment proof intake (customer-submitted, NEVER auto-confirmed) ----
create table public.payment_proof_submissions (
  id uuid primary key default gen_random_uuid(),
  submission_number text not null unique default public.gen_code('PP', 'public.payment_number_seq'),
  idempotency_key uuid unique,
  booking_ref text not null,                     -- as typed by the customer
  booking_request_id uuid references public.booking_requests(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  customer_name text not null,
  amount numeric(12,3) not null check (amount > 0),
  currency char(3) not null default 'BHD',
  transaction_reference text,
  storage_path text not null,                    -- private 'payment-proofs' bucket
  file_name text,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','application/pdf')),
  notes text check (notes is null or length(notes) <= 1000),
  status public.proof_status not null default 'pending',   -- pending = "Pending Verification"
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.payment_proof_submissions (status, created_at desc);
create index on public.payment_proof_submissions (booking_request_id);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email citext,
  phone text,
  subject text,
  message text not null check (length(message) <= 4000),
  language char(2),
  status text not null default 'new' check (status in ('new','read','replied','spam')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.contact_messages (status, created_at desc);

-- ---------- triggers on new tables ------------------------------------------
do $$ declare t text; begin
  foreach t in array array['box_sizes','shipping_modes','cargo_item_categories','cargo_items','payment_proof_submissions','contact_messages'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
  foreach t in array array['booking_requests','payment_proof_submissions','cargo_items','box_sizes','shipping_modes','services','destinations','cities'] loop
    execute format('create trigger audit_row_change after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- ---------- RLS ---------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['box_sizes','shipping_modes','cargo_item_categories','cargo_items','booking_request_items','payment_proof_submissions','contact_messages'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy box_sizes_read on public.box_sizes for select to anon, authenticated using (is_active or public.is_staff());
create policy box_sizes_write on public.box_sizes for all to authenticated using (public.is_manager_or_above()) with check (public.is_manager_or_above());
create policy shipping_modes_read on public.shipping_modes for select to anon, authenticated using (is_active or public.is_staff());
create policy shipping_modes_write on public.shipping_modes for all to authenticated using (public.is_manager_or_above()) with check (public.is_manager_or_above());
create policy cargo_cat_read on public.cargo_item_categories for select to anon, authenticated using (is_active or public.is_staff());
create policy cargo_cat_write on public.cargo_item_categories for all to authenticated using (public.is_manager_or_above()) with check (public.is_manager_or_above());
create policy cargo_items_read on public.cargo_items for select to anon, authenticated using (is_active or public.is_staff());
create policy cargo_items_write on public.cargo_items for all to authenticated using (public.is_manager_or_above()) with check (public.is_manager_or_above());

-- Intake tables: no anon/customer access at all. Public submissions go through server routes (service role).
create policy request_items_staff on public.booking_request_items for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy proof_subs_staff_read on public.payment_proof_submissions for select to authenticated using (public.is_staff());
create policy proof_subs_staff_update on public.payment_proof_submissions for update to authenticated
  using (public.has_permission('payments.verify')) with check (public.has_permission('payments.verify'));
create policy contact_staff on public.contact_messages for all to authenticated using (public.is_staff()) with check (public.is_staff());

grant select, insert, update, delete on public.box_sizes, public.shipping_modes, public.cargo_item_categories, public.cargo_items,
  public.booking_request_items, public.payment_proof_submissions, public.contact_messages to authenticated;
grant all on public.box_sizes, public.shipping_modes, public.cargo_item_categories, public.cargo_items,
  public.booking_request_items, public.payment_proof_submissions, public.contact_messages to service_role;
grant select on public.box_sizes, public.shipping_modes, public.cargo_item_categories, public.cargo_items to anon;
grant usage, select on all sequences in schema public to service_role;
