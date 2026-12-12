-- =====================================================================
-- BRIGHT HOPE CARGO — Phase 1 schema
-- Run order: 0001 schema -> 0002 functions/triggers -> 0003 RLS -> 0004 storage -> 0005 reference data
-- =====================================================================
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------- Enums ----------------------------------------------------
create type public.booking_status as enum
  ('draft','confirmed','collected','received_at_hub','in_transit','arrived','out_for_delivery','delivered','cancelled','on_hold');
create type public.shipment_status as enum
  ('pending','received_at_hub','packed','manifested','in_transit','customs','arrived','out_for_delivery','delivered','returned','lost','cancelled');
create type public.booking_request_status as enum ('new','contacted','converted','rejected','spam');
create type public.payment_status as enum ('unpaid','pending_verification','partially_paid','paid','rejected','refunded');
create type public.payment_method as enum ('cash','bank_transfer','card','online','cheque');
create type public.order_status as enum ('pending','confirmed','processing','shipped','delivered','cancelled','refunded');
create type public.manifest_status as enum ('draft','finalized','dispatched','received');
create type public.proof_status as enum ('pending','approved','rejected');

-- ---------- Number generators ---------------------------------------
create sequence public.customer_code_seq;
create sequence public.booking_number_seq;
create sequence public.request_number_seq;
create sequence public.tracking_number_seq;
create sequence public.manifest_number_seq;
create sequence public.order_number_seq;
create sequence public.payment_number_seq;
create sequence public.receipt_number_seq;

-- e.g. BK-26-000042 (SECURITY DEFINER so any inserting role can advance the sequence)
create or replace function public.gen_code(p_prefix text, p_seq text, p_width int default 6)
returns text language sql security definer set search_path = '' as $$
  select p_prefix || '-' || to_char(now(), 'YY') || '-' || lpad(nextval(p_seq::regclass)::text, p_width, '0')
$$;

-- e.g. BHC2612004217A3F : prefix + YYMM + sequence + 3 random hex chars (harder to enumerate)
create or replace function public.gen_tracking_number()
returns text language sql security definer set search_path = '' as $$
  select 'BHC' || to_char(now(), 'YYMM') || lpad(nextval('public.tracking_number_seq')::text, 6, '0')
         || upper(substr(encode(extensions.gen_random_bytes(2), 'hex'), 1, 3))
$$;

-- ---------- Identity & access ---------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]+$'),
  name text not null,
  portal text not null check (portal in ('admin','agent','public')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]+\.[a-z_]+$'),
  module text not null,
  description text,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);
create index on public.role_permissions (permission_id);

-- ---------- Geography ------------------------------------------------
create table public.destinations (
  id uuid primary key default gen_random_uuid(),
  code char(2) not null unique,             -- ISO 3166-1 alpha-2
  name_en text not null,
  name_ar text,
  name_ur text,
  currency_code char(3),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  destination_id uuid not null references public.destinations(id) on delete restrict,
  name_en text not null,
  name_ar text,
  name_ur text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (destination_id, name_en)
);
create index on public.cities (destination_id);

create table public.hubs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]+$'),
  name text not null,
  destination_id uuid not null references public.destinations(id) on delete restrict,
  city_id uuid references public.cities(id) on delete set null,
  address text,
  phone text,
  email citext,
  is_origin boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.hubs (destination_id);

-- ---------- Profiles, staff, agents ---------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  username citext unique check (username ~ '^[a-z0-9_.-]{3,32}$'),
  email citext,
  full_name text,
  phone text,
  avatar_path text,
  preferred_language text not null default 'en' check (preferred_language in ('en','ur','ar')),
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.profiles (role_id);
create index on public.profiles (email);

create table public.staff (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  employee_code text unique,
  hub_id uuid references public.hubs(id) on delete set null,
  job_title text,
  hired_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agents (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  agent_code text not null unique,
  company_name text,
  destination_id uuid references public.destinations(id) on delete set null,
  commission_rate numeric(5,2) not null default 0 check (commission_rate between 0 and 100),
  is_all_hubs boolean not null default false,   -- true = access to every hub
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agent_hubs (
  agent_id uuid not null references public.agents(profile_id) on delete cascade,
  hub_id uuid not null references public.hubs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (agent_id, hub_id)
);
create index on public.agent_hubs (hub_id);

-- ---------- Customers & services ------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_code text not null unique default public.gen_code('CU', 'public.customer_code_seq'),
  profile_id uuid unique references public.profiles(id) on delete set null,
  full_name text not null,
  phone text,
  whatsapp text,
  email citext,
  address text,
  destination_id uuid references public.destinations(id) on delete set null,
  city_id uuid references public.cities(id) on delete set null,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.customers using gin (full_name gin_trgm_ops);
create index on public.customers (phone);
create index on public.customers (email);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_en text not null,
  name_ar text,
  name_ur text,
  description_en text,
  description_ar text,
  description_ur text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Bookings -------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_number text not null unique default public.gen_code('BK', 'public.booking_number_seq'),
  customer_id uuid not null references public.customers(id) on delete restrict,
  service_id uuid references public.services(id) on delete restrict,
  hub_id uuid not null references public.hubs(id) on delete restrict,
  agent_id uuid references public.agents(profile_id) on delete set null,
  destination_id uuid not null references public.destinations(id) on delete restrict,
  destination_city_id uuid references public.cities(id) on delete set null,
  status public.booking_status not null default 'draft',
  payment_status public.payment_status not null default 'unpaid',
  receiver_name text,
  receiver_phone text,
  receiver_address text,
  currency char(3) not null default 'BHD',
  subtotal numeric(12,3) not null default 0 check (subtotal >= 0),
  discount_amount numeric(12,3) not null default 0 check (discount_amount >= 0),
  vat_amount numeric(12,3) not null default 0 check (vat_amount >= 0),
  total numeric(12,3) not null default 0 check (total >= 0),
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.bookings (customer_id);
create index on public.bookings (hub_id);
create index on public.bookings (agent_id);
create index on public.bookings (destination_id);
create index on public.bookings (status);
create index on public.bookings (created_at desc);

create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  request_number text not null unique default public.gen_code('RQ', 'public.request_number_seq'),
  customer_name text not null,
  phone text not null,
  email citext,
  service_id uuid references public.services(id) on delete set null,
  destination_id uuid references public.destinations(id) on delete set null,
  pickup_address text,
  description text,
  estimated_weight_kg numeric(10,3) check (estimated_weight_kg is null or estimated_weight_kg >= 0),
  status public.booking_request_status not null default 'new',
  assigned_to uuid references public.profiles(id) on delete set null,
  converted_booking_id uuid references public.bookings(id) on delete set null,
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.booking_requests (status, created_at desc);

create table public.booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  description text not null,
  quantity int not null default 1 check (quantity > 0),
  unit_price numeric(12,3) not null default 0 check (unit_price >= 0),
  weight_kg numeric(10,3) check (weight_kg is null or weight_kg >= 0),
  declared_value numeric(12,3) check (declared_value is null or declared_value >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.booking_items (booking_id);

create table public.shipment_boxes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  box_number int not null check (box_number > 0),
  tracking_number text not null unique default public.gen_tracking_number(),
  weight_kg numeric(10,3) check (weight_kg is null or weight_kg >= 0),
  length_cm numeric(8,2), width_cm numeric(8,2), height_cm numeric(8,2),
  status public.shipment_status not null default 'pending',
  current_hub_id uuid references public.hubs(id) on delete set null,
  label_printed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (booking_id, box_number)
);
create index on public.shipment_boxes (status);
create index on public.shipment_boxes (current_hub_id);

create table public.shipment_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  shipment_box_id uuid references public.shipment_boxes(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  hub_id uuid references public.hubs(id) on delete set null,
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.shipment_status_history (booking_id, created_at desc);
create index on public.shipment_status_history (shipment_box_id, created_at desc);

create table public.tracking_events (
  id uuid primary key default gen_random_uuid(),
  shipment_box_id uuid not null references public.shipment_boxes(id) on delete cascade,
  event_type text not null,
  description text,
  location text,
  hub_id uuid references public.hubs(id) on delete set null,
  is_public boolean not null default true,
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.tracking_events (shipment_box_id, occurred_at desc);

-- ---------- Manifests -----------------------------------------------
create table public.manifests (
  id uuid primary key default gen_random_uuid(),
  manifest_number text not null unique default public.gen_code('MF', 'public.manifest_number_seq'),
  origin_hub_id uuid not null references public.hubs(id) on delete restrict,
  destination_hub_id uuid not null references public.hubs(id) on delete restrict,
  status public.manifest_status not null default 'draft',
  transport_mode text check (transport_mode in ('air','sea','land')),
  transport_reference text,
  dispatched_at timestamptz,
  arrived_at timestamptz,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (origin_hub_id <> destination_hub_id)
);
create index on public.manifests (origin_hub_id);
create index on public.manifests (destination_hub_id);

create table public.manifest_boxes (
  manifest_id uuid not null references public.manifests(id) on delete cascade,
  shipment_box_id uuid not null references public.shipment_boxes(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (manifest_id, shipment_box_id)
);
create index on public.manifest_boxes (shipment_box_id);

-- ---------- Shop -----------------------------------------------------
create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.product_categories(id) on delete set null,
  slug text not null unique,
  name_en text not null, name_ar text, name_ur text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.product_categories(id) on delete set null,
  sku text not null unique,
  slug text not null unique,
  name_en text not null, name_ar text, name_ur text,
  description_en text, description_ar text, description_ur text,
  price numeric(12,3) not null check (price >= 0),
  currency char(3) not null default 'BHD',
  stock_quantity int not null default 0 check (stock_quantity >= 0),
  is_active boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.products (category_id);
create index on public.products (is_active, is_featured);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null,
  alt_text text,
  sort_order int not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.product_images (product_id);

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete cascade,
  session_token uuid unique default gen_random_uuid(),
  status text not null default 'active' check (status in ('active','converted','abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.carts (customer_id);

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity int not null check (quantity > 0),
  unit_price numeric(12,3) not null check (unit_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, product_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default public.gen_code('OR', 'public.order_number_seq'),
  customer_id uuid not null references public.customers(id) on delete restrict,
  cart_id uuid references public.carts(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  status public.order_status not null default 'pending',
  payment_status public.payment_status not null default 'unpaid',
  currency char(3) not null default 'BHD',
  subtotal numeric(12,3) not null default 0 check (subtotal >= 0),
  vat_amount numeric(12,3) not null default 0 check (vat_amount >= 0),
  shipping_amount numeric(12,3) not null default 0 check (shipping_amount >= 0),
  total numeric(12,3) not null default 0 check (total >= 0),
  shipping_name text, shipping_phone text, shipping_address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.orders (customer_id);
create index on public.orders (status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,           -- snapshot at purchase time
  sku text,
  quantity int not null check (quantity > 0),
  unit_price numeric(12,3) not null check (unit_price >= 0),
  line_total numeric(12,3) generated always as (quantity * unit_price) stored,
  created_at timestamptz not null default now()
);
create index on public.order_items (order_id);

-- ---------- Payments -------------------------------------------------
create table public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  bank_name text not null,
  account_name text not null,
  account_number text not null,
  iban text,
  swift_code text,
  currency char(3) not null default 'BHD',
  is_active boolean not null default true,
  is_public boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_number text not null unique default public.gen_code('PY', 'public.payment_number_seq'),
  booking_id uuid references public.bookings(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete restrict,
  amount numeric(12,3) not null check (amount > 0),
  currency char(3) not null default 'BHD',
  method public.payment_method not null,
  status public.payment_status not null default 'unpaid',
  reference text,
  paid_at timestamptz,
  received_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (booking_id is not null or order_id is not null)
);
create index on public.payments (booking_id);
create index on public.payments (order_id);
create index on public.payments (customer_id);
create index on public.payments (status);

create table public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  storage_path text not null,           -- path inside the private 'payment-proofs' bucket
  file_name text,
  mime_type text check (mime_type is null or mime_type in ('image/jpeg','image/png','image/webp','application/pdf')),
  status public.proof_status not null default 'pending',
  uploaded_by uuid references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payment_proofs (payment_id);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique default public.gen_code('RC', 'public.receipt_number_seq'),
  payment_id uuid not null references public.payments(id) on delete restrict,
  booking_id uuid references public.bookings(id) on delete set null,
  total numeric(12,3) not null check (total >= 0),
  vat_number text,
  pdf_path text,
  issued_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.receipts (payment_id);

-- ---------- System ---------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  data jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, is_read, created_at desc);

create table public.company_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_role text,
  action text not null,                 -- INSERT | UPDATE | DELETE | custom
  table_name text,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (table_name, created_at desc);
create index on public.audit_logs (actor_id, created_at desc);
