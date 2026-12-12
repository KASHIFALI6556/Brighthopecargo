-- =====================================================================
-- Helper functions, triggers, audit, public tracking lookup
-- =====================================================================

-- ---------- Authorization helpers (SECURITY DEFINER: bypass RLS safely) ----
create or replace function public.current_role_code()
returns text language sql stable security definer set search_path = '' as $$
  select r.code from public.profiles p join public.roles r on r.id = p.role_id
  where p.id = auth.uid() and p.is_active
$$;

create or replace function public.is_admin()            -- Super Admin
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_code() = 'super_admin', false)
$$;

create or replace function public.is_manager_or_above()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_code() in ('super_admin','manager'), false)
$$;

create or replace function public.is_staff()            -- any admin-portal role
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_code() in ('super_admin','manager','staff'), false)
$$;

create or replace function public.is_agent()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_code() = 'agent', false)
$$;

create or replace function public.has_permission(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1
    from public.profiles pr
    join public.role_permissions rp on rp.role_id = pr.role_id
    join public.permissions pm on pm.id = rp.permission_id
    where pr.id = auth.uid() and pr.is_active and pm.code = p_code
  )
$$;

-- Hubs the current agent may access (all active hubs if is_all_hubs).
create or replace function public.my_hub_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select h.id from public.hubs h
  where public.is_agent()
    and (
      exists (select 1 from public.agents a where a.profile_id = auth.uid() and a.is_all_hubs)
      or h.id in (select ah.hub_id from public.agent_hubs ah where ah.agent_id = auth.uid())
    )
$$;

create or replace function public.my_customer_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.customers c where c.profile_id = auth.uid() limit 1
$$;

-- ---------- updated_at ---------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t record;
begin
  for t in
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'updated_at'
      and table_name in (select tablename from pg_tables where schemaname = 'public')
  loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t.table_name);
  end loop;
end $$;

-- ---------- New auth user -> profile (default role: customer) ------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, role_id, email, username, full_name)
  values (
    new.id,
    (select id from public.roles where code = 'customer'),
    new.email,
    nullif(lower(new.raw_user_meta_data ->> 'username'), ''),
    new.raw_user_meta_data ->> 'full_name'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Privilege-escalation guard on profiles -----------------------
-- Signed-in users may edit their own harmless fields only. Role, status, username,
-- email and the forced-password-change flag change only via service role or Super Admin.
create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;     -- service role / Super Admin
  end if;
  if new.role_id is distinct from old.role_id
     or new.is_active is distinct from old.is_active
     or new.username is distinct from old.username
     or new.email is distinct from old.email
     or new.must_change_password is distinct from old.must_change_password then
    raise exception 'not allowed to change protected profile fields' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- ---------- Box status history ------------------------------------------
create or replace function public.log_box_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.shipment_status_history
      (booking_id, shipment_box_id, from_status, to_status, hub_id, changed_by)
    values
      (new.booking_id, new.id,
       case when tg_op = 'UPDATE' then old.status::text end,
       new.status::text, new.current_hub_id, auth.uid());
  end if;
  return new;
end $$;

create trigger log_box_status after insert or update of status on public.shipment_boxes
  for each row execute function public.log_box_status();

-- ---------- Audit logging -------------------------------------------------
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  j := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  insert into public.audit_logs (actor_id, actor_role, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(), public.current_role_code(), tg_op, tg_table_name,
    coalesce(j ->> 'id', j ->> 'profile_id', j ->> 'key'),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','staff','agents','agent_hubs','hubs','role_permissions','customers',
    'bookings','shipment_boxes','manifests','products','orders',
    'payments','payment_proofs','receipts','company_settings','bank_accounts'
  ] loop
    execute format('create trigger audit_row_change after insert or update or delete on public.%I
                    for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- ---------- Public tracking lookup (the ONLY anonymous window into shipments) ----
create or replace function public.track_shipment(p_tracking_number text)
returns table (tracking_number text, status text, destination text, last_updated timestamptz, events jsonb)
language sql stable security definer set search_path = '' as $$
  select sb.tracking_number,
         sb.status::text,
         d.name_en,
         sb.updated_at,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'event_type', te.event_type, 'description', te.description,
                    'location', te.location, 'occurred_at', te.occurred_at)
                  order by te.occurred_at desc)
           from public.tracking_events te
           where te.shipment_box_id = sb.id and te.is_public
         ), '[]'::jsonb)
  from public.shipment_boxes sb
  join public.bookings b on b.id = sb.booking_id
  join public.destinations d on d.id = b.destination_id
  where sb.tracking_number = upper(trim(p_tracking_number))
$$;

revoke all on function public.track_shipment(text) from public;
grant execute on function public.track_shipment(text) to anon, authenticated;
