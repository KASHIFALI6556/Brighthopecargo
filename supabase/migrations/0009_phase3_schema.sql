-- =====================================================================
-- PHASE 3 — Super Admin / office management: schema, permissions, RLS
-- Additive. Nothing from Phase 1 / 2 is dropped. Run after 0008.
-- =====================================================================

-- Payment method "other" (spec: Cash / Bank Transfer / Online / Other)
alter type public.payment_method add value if not exists 'other';

-- ---------- New permissions -------------------------------------------------
insert into public.permissions (code, module, description) values
  ('requests.view','requests','View pending booking requests'),
  ('requests.approve','requests','Approve / reject / convert booking requests'),
  ('customers.view','customers','View customers'),
  ('payments.record','payments','Record payments'),
  ('payments.refund','payments','Record refunds'),
  ('expenses.view','expenses','View expenses and profit/loss'),
  ('expenses.manage','expenses','Add / edit expenses'),
  ('hubs.manage','admin','Manage hubs'),
  ('website.manage','admin','Manage website content'),
  ('orders.view','shop','View product orders'),
  ('products.view','shop','View products')
on conflict (code) do nothing;

-- Defaults. Super Admin has everything implicitly; per-user overrides refine these.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on (
  (r.code = 'manager' and p.code in ('requests.view','requests.approve','customers.view','payments.record','payments.refund',
     'expenses.view','expenses.manage','orders.view','products.view','agents.manage'))
  or (r.code = 'staff' and p.code in ('requests.view','requests.approve','customers.view','payments.record','orders.view','products.view'))
)
on conflict do nothing;

-- ---------- Per-user permission overrides ------------------------------------
create table public.user_permissions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  granted boolean not null,                 -- true = extra grant, false = explicit deny
  created_at timestamptz not null default now(),
  primary key (user_id, permission_id)
);

-- has_permission now: Super Admin = all; office roles = role defaults refined by overrides;
-- agents / customers never get office permissions (they are limited by hub / ownership policies).
create or replace function public.profile_has_permission(p_profile uuid, p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when r.code = 'super_admin' then true
    when r.code not in ('manager','staff') then false
    else coalesce(
      (select up.granted from public.user_permissions up join public.permissions pm on pm.id = up.permission_id
        where up.user_id = pr.id and pm.code = p_code),
      exists (select 1 from public.role_permissions rp join public.permissions pm on pm.id = rp.permission_id
               where rp.role_id = pr.role_id and pm.code = p_code))
  end
  from public.profiles pr join public.roles r on r.id = pr.role_id
  where pr.id = p_profile and pr.is_active
$$;

create or replace function public.has_permission(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.profile_has_permission(auth.uid(), p_code), false)
$$;

create or replace function public.my_permissions()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(pm.code order by pm.code), '{}')
  from public.permissions pm where public.profile_has_permission(auth.uid(), pm.code)
$$;
grant execute on function public.my_permissions() to authenticated;
revoke execute on function public.profile_has_permission(uuid, text) from public, anon, authenticated;
grant execute on function public.profile_has_permission(uuid, text) to service_role;

-- ---------- Login history ---------------------------------------------------
create table public.login_history (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  identifier text,
  success boolean not null,
  reason text,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index on public.login_history (user_id, created_at desc);
create index on public.login_history (created_at desc);

-- ---------- Expenses ------------------------------------------------------------
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]+$'),
  name_en text not null, name_ar text, name_ur text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories(id) on delete restrict,
  description text not null,
  amount numeric(12,3) not null check (amount > 0),
  currency char(3) not null default 'BHD',
  expense_date date not null default current_date,
  method public.payment_method not null default 'cash',
  attachment_path text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.expenses (expense_date desc);
create index on public.expenses (category_id);

insert into public.expense_categories (code, name_en, name_ar, name_ur, sort_order) values
  ('office','Office Expenses','مصاريف المكتب','دفتری اخراجات',1),
  ('salaries','Staff Salaries','رواتب الموظفين','عملے کی تنخواہیں',2),
  ('transport','Transport Expenses','مصاريف النقل','ٹرانسپورٹ اخراجات',3),
  ('fuel','Fuel','وقود','ایندھن',4),
  ('packing_material','Packing Material','مواد التغليف','پیکنگ کا سامان',5),
  ('warehouse','Warehouse Expenses','مصاريف المستودع','گودام کے اخراجات',6),
  ('other','Other Expenses','مصاريف أخرى','دیگر اخراجات',7)
on conflict (code) do nothing;

-- ---------- Website management (CMS) ------------------------------------------
create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title_en text not null, title_ar text, title_ur text,
  subtitle_en text, subtitle_ar text, subtitle_ur text,
  image_path text,
  link_url text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  question_en text not null, question_ar text, question_ur text,
  answer_en text not null, answer_ar text, answer_ur text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  message_en text not null, message_ar text, message_ur text,
  link_url text,
  starts_at timestamptz, ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Which destinations a shop product can be ordered for (none listed = everywhere)
create table public.product_destinations (
  product_id uuid not null references public.products(id) on delete cascade,
  destination_id uuid not null references public.destinations(id) on delete cascade,
  primary key (product_id, destination_id)
);

-- ---------- Existing tables: additions ------------------------------------------
alter table public.customers add column if not exists cpr text;
create index if not exists customers_cpr_idx on public.customers (cpr);

alter table public.booking_requests
  add column if not exists admin_note text,
  add column if not exists rejected_reason text;

alter table public.bookings
  add column if not exists tracking_number text unique,
  add column if not exists source_request_id uuid references public.booking_requests(id) on delete set null,
  add column if not exists rate_per_kg numeric(12,3) not null default 0 check (rate_per_kg >= 0),
  add column if not exists insurance numeric(12,3) not null default 0 check (insurance >= 0),
  add column if not exists packing numeric(12,3) not null default 0 check (packing >= 0),
  add column if not exists additional_charges numeric(12,3) not null default 0 check (additional_charges >= 0),
  add column if not exists vat_percent numeric(5,2) not null default 0 check (vat_percent between 0 and 100),
  add column if not exists amount_paid numeric(12,3) not null default 0 check (amount_paid >= 0),
  add column if not exists box_count int not null default 1 check (box_count > 0),
  add column if not exists total_weight_kg numeric(10,3) not null default 0 check (total_weight_kg >= 0),
  add column if not exists box_size_id uuid references public.box_sizes(id) on delete set null,
  add column if not exists shipping_mode_id uuid references public.shipping_modes(id) on delete set null,
  add column if not exists receiver_city text, add column if not exists receiver_village text,
  add column if not exists receiver_district text, add column if not exists receiver_landmark text,
  add column if not exists receiver_police_station text,
  add column if not exists special_instructions text,
  add column if not exists delivered_at timestamptz,
  add column if not exists cancelled_reason text;
create index if not exists bookings_payment_status_idx on public.bookings (payment_status);
create index if not exists bookings_source_request_idx on public.bookings (source_request_id);

alter table public.payments
  add column if not exists kind text not null default 'payment' check (kind in ('payment','refund')),
  add column if not exists note text,
  add column if not exists proof_submission_id uuid references public.payment_proof_submissions(id) on delete set null;

alter table public.receipts
  alter column payment_id drop not null,
  add column if not exists kind text not null default 'payment' check (kind in ('booking','payment','refund')),
  add column if not exists order_id uuid references public.orders(id) on delete set null;
create index if not exists receipts_booking_idx on public.receipts (booking_id);

alter table public.products
  add column if not exists purchase_price numeric(12,3) check (purchase_price is null or purchase_price >= 0),
  add column if not exists sale_price numeric(12,3) check (sale_price is null or sale_price >= 0),
  add column if not exists availability text not null default 'auto' check (availability in ('auto','in_stock','out_of_stock','preorder'));

alter table public.order_items add column if not exists unit_cost numeric(12,3) check (unit_cost is null or unit_cost >= 0);

alter table public.payment_proof_submissions add column if not exists payment_id uuid references public.payments(id) on delete set null;

-- Buckets for CMS images and expense attachments
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('site-assets',   'site-assets',   true,  5242880,  array['image/jpeg','image/png','image/webp','image/svg+xml']),
  ('expense-files', 'expense-files', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy "site assets public read" on storage.objects for select to anon, authenticated using (bucket_id = 'site-assets');
create policy "site assets managed" on storage.objects for all to authenticated
  using (bucket_id = 'site-assets' and public.has_permission('website.manage'))
  with check (bucket_id = 'site-assets' and public.has_permission('website.manage'));
create policy "expense files managed" on storage.objects for all to authenticated
  using (bucket_id = 'expense-files' and public.has_permission('expenses.view'))
  with check (bucket_id = 'expense-files' and public.has_permission('expenses.manage'));

-- ---------- Triggers on new tables --------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['expense_categories','expenses','banners','faqs','announcements'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
  foreach t in array array['expenses','expense_categories','banners','faqs','announcements','user_permissions','product_destinations','product_categories','product_images','order_items'] loop
    execute format('create trigger audit_row_change after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- audit_row_change used `id|profile_id|key` as the record id; make it cope with composite-key tables too
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  j := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  insert into public.audit_logs (actor_id, actor_role, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(), public.current_role_code(), tg_op, tg_table_name,
    coalesce(j ->> 'id', j ->> 'profile_id', j ->> 'key', j ->> 'user_id', j ->> 'product_id'),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return null;
end $$;

-- ---------- Notifications: fan-out to office users who hold a permission -----------------
create or replace function public.notify_staff(p_type text, p_title text, p_body text, p_data jsonb, p_permission text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, title, body, data)
  select pr.id, p_type, p_title, p_body, coalesce(p_data, '{}'::jsonb)
  from public.profiles pr join public.roles r on r.id = pr.role_id
  where pr.is_active and r.code in ('super_admin','manager','staff')
    and public.profile_has_permission(pr.id, p_permission);
end $$;
revoke all on function public.notify_staff(text, text, text, jsonb, text) from public, anon, authenticated;

create or replace function public.trg_notify_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_staff('new_request', 'NEW BOOKING FROM ' || upper(coalesce(new.sender_name, new.customer_name)),
    new.request_number, jsonb_build_object('request_id', new.id, 'reference', new.request_number), 'requests.view');
  return new;
end $$;
create trigger notify_new_request after insert on public.booking_requests
  for each row execute function public.trg_notify_request();

create or replace function public.trg_notify_proof()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_staff('payment_proof', 'New payment proof from ' || new.customer_name,
    new.submission_number || ' — ' || new.amount::text || ' ' || new.currency,
    jsonb_build_object('submission_id', new.id), 'payments.verify');
  return new;
end $$;
create trigger notify_new_proof after insert on public.payment_proof_submissions
  for each row execute function public.trg_notify_proof();

create or replace function public.trg_notify_order()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_staff('new_order', 'New order ' || new.order_number, new.total::text || ' ' || new.currency,
    jsonb_build_object('order_id', new.id), 'orders.view');
  return new;
end $$;
create trigger notify_new_order after insert on public.orders
  for each row execute function public.trg_notify_order();

create or replace function public.trg_notify_agent_booking()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and public.is_agent() then
    perform public.notify_staff('agent_booking', 'New booking by agent: ' || new.booking_number, null,
      jsonb_build_object('booking_id', new.id), 'bookings.view');
  end if;
  return new;
end $$;
create trigger notify_agent_booking after insert on public.bookings
  for each row execute function public.trg_notify_agent_booking();

-- ---------- Agents may not touch money / ownership fields ----------------------------------
create or replace function public.bookings_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_staff() then return new; end if;
  if new.subtotal is distinct from old.subtotal or new.discount_amount is distinct from old.discount_amount
     or new.vat_amount is distinct from old.vat_amount or new.total is distinct from old.total
     or new.amount_paid is distinct from old.amount_paid or new.payment_status is distinct from old.payment_status
     or new.rate_per_kg is distinct from old.rate_per_kg or new.insurance is distinct from old.insurance
     or new.packing is distinct from old.packing or new.additional_charges is distinct from old.additional_charges
     or new.vat_percent is distinct from old.vat_percent
     or new.agent_id is distinct from old.agent_id or new.hub_id is distinct from old.hub_id
     or new.customer_id is distinct from old.customer_id then
    raise exception 'not allowed to change financial or ownership fields' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger bookings_guard before update on public.bookings
  for each row execute function public.bookings_guard();

-- ---------- Row Level Security: permission-based office policies --------------------------------
alter table public.user_permissions enable row level security;
alter table public.login_history enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.banners enable row level security;
alter table public.faqs enable row level security;
alter table public.announcements enable row level security;
alter table public.product_destinations enable row level security;

create policy user_perms_admin on public.user_permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy login_history_read on public.login_history for select to authenticated using (public.is_admin() or user_id = auth.uid());
create policy exp_cat_read on public.expense_categories for select to authenticated using (public.has_permission('expenses.view'));
create policy exp_cat_write on public.expense_categories for all to authenticated using (public.has_permission('expenses.manage')) with check (public.has_permission('expenses.manage'));
create policy expenses_read on public.expenses for select to authenticated using (public.has_permission('expenses.view'));
create policy expenses_write on public.expenses for all to authenticated using (public.has_permission('expenses.manage')) with check (public.has_permission('expenses.manage'));
create policy banners_read on public.banners for select to anon, authenticated using (is_active or public.has_permission('website.manage'));
create policy banners_write on public.banners for all to authenticated using (public.has_permission('website.manage')) with check (public.has_permission('website.manage'));
create policy faqs_read on public.faqs for select to anon, authenticated using (is_active or public.has_permission('website.manage'));
create policy faqs_write on public.faqs for all to authenticated using (public.has_permission('website.manage')) with check (public.has_permission('website.manage'));
create policy ann_read on public.announcements for select to anon, authenticated using (is_active or public.has_permission('website.manage'));
create policy ann_write on public.announcements for all to authenticated using (public.has_permission('website.manage')) with check (public.has_permission('website.manage'));
create policy prod_dest_read on public.product_destinations for select to anon, authenticated using (true);
create policy prod_dest_write on public.product_destinations for all to authenticated using (public.has_permission('products.manage')) with check (public.has_permission('products.manage'));

-- Replace the broad is_staff() policies of Phase 1/2 with permission-based ones.
drop policy if exists customers_read on public.customers;
drop policy if exists customers_staff_write on public.customers;
create policy customers_read on public.customers for select to authenticated using (
  public.has_permission('customers.view') or public.has_permission('customers.manage') or public.has_permission('bookings.view')
  or profile_id = auth.uid()
  or (public.is_agent() and exists (select 1 from public.bookings b where b.customer_id = customers.id and b.hub_id in (select public.my_hub_ids())))
  or (public.is_agent() and created_by = auth.uid()));
create policy customers_staff_write on public.customers for all to authenticated
  using (public.has_permission('customers.manage')) with check (public.has_permission('customers.manage'));

drop policy if exists booking_requests_staff on public.booking_requests;
create policy booking_requests_read on public.booking_requests for select to authenticated using (public.has_permission('requests.view'));
create policy booking_requests_write on public.booking_requests for update to authenticated
  using (public.has_permission('requests.approve')) with check (public.has_permission('requests.approve'));
drop policy if exists request_items_staff on public.booking_request_items;
create policy request_items_read on public.booking_request_items for select to authenticated using (public.has_permission('requests.view'));
create policy request_items_write on public.booking_request_items for all to authenticated
  using (public.has_permission('requests.approve')) with check (public.has_permission('requests.approve'));

drop policy if exists bookings_read on public.bookings;
drop policy if exists bookings_staff_write on public.bookings;
create policy bookings_read on public.bookings for select to authenticated using (
  public.has_permission('bookings.view') or public.has_permission('bookings.manage')
  or customer_id = public.my_customer_id()
  or (public.is_agent() and hub_id in (select public.my_hub_ids())));
create policy bookings_staff_write on public.bookings for all to authenticated
  using (public.has_permission('bookings.manage')) with check (public.has_permission('bookings.manage'));

create or replace function public.can_write_booking(p_booking uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_permission('bookings.manage') or public.has_permission('shipments.update') or (
    public.is_agent() and exists (
      select 1 from public.bookings b where b.id = p_booking and b.hub_id in (select public.my_hub_ids())))
$$;

drop policy if exists payments_read on public.payments;
drop policy if exists payments_staff_write on public.payments;
create policy payments_read on public.payments for select to authenticated using (
  public.has_permission('payments.view') or customer_id = public.my_customer_id()
  or (public.is_agent() and booking_id is not null and exists (
        select 1 from public.bookings b where b.id = booking_id and b.hub_id in (select public.my_hub_ids()))));
-- writes to payments go through SECURITY DEFINER functions (record_payment / record_refund), not direct DML.

drop policy if exists receipts_read on public.receipts;
drop policy if exists receipts_staff_write on public.receipts;
create policy receipts_read on public.receipts for select to authenticated
  using (public.has_permission('receipts.issue') or public.has_permission('payments.view') or public.has_permission('bookings.view'));

drop policy if exists orders_read on public.orders;
drop policy if exists orders_staff_write on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (public.has_permission('orders.view') or public.has_permission('orders.manage') or customer_id = public.my_customer_id());
create policy orders_staff_write on public.orders for update to authenticated
  using (public.has_permission('orders.manage')) with check (public.has_permission('orders.manage'));
drop policy if exists order_items_read on public.order_items;
drop policy if exists order_items_staff_write on public.order_items;
create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

drop policy if exists proof_subs_staff_read on public.payment_proof_submissions;
create policy proof_subs_staff_read on public.payment_proof_submissions for select to authenticated
  using (public.has_permission('payments.verify') or public.has_permission('payments.view'));

drop policy if exists contact_staff on public.contact_messages;
create policy contact_staff on public.contact_messages for all to authenticated
  using (public.has_permission('requests.view')) with check (public.has_permission('requests.approve'));

drop policy if exists audit_admin_read on public.audit_logs;
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.has_permission('audit.view'));

-- Grants for the new tables (authenticated: RLS decides; anon: public CMS reads only)
grant select, insert, update, delete on public.user_permissions, public.login_history, public.expense_categories, public.expenses,
  public.banners, public.faqs, public.announcements, public.product_destinations to authenticated;
grant all on public.user_permissions, public.login_history, public.expense_categories, public.expenses,
  public.banners, public.faqs, public.announcements, public.product_destinations to service_role;
grant select on public.banners, public.faqs, public.announcements, public.product_destinations to anon;
grant usage, select on all sequences in schema public to authenticated, service_role;
