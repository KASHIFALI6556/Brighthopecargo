-- =====================================================================================================
-- Phase 4 — Agent Portal & hub management
-- Principle: agents never write to core tables directly. Every agent action is a SECURITY DEFINER function that
-- checks (1) the caller is an active agent, (2) the agent holds the specific agent.* permission, (3) the booking
-- belongs to one of the agent's hubs (my_hub_ids()), and writes an audit entry. RLS limits what agents can READ.
-- =====================================================================================================

-- ---------- Permissions -------------------------------------------------------------------------
insert into public.permissions (code, module, description) values
  ('agent.status',   'agent', 'Update shipment status'),
  ('agent.book',     'agent', 'Create field bookings'),
  ('agent.manifest', 'agent', 'Create and dispatch manifests'),
  ('agent.deliver',  'agent', 'Record deliveries and proof of delivery'),
  ('agent.payments', 'agent', 'Record payment collections'),
  ('agent.notes',    'agent', 'Add hub notes')
on conflict (code) do nothing;
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.code like 'agent.%' where r.code = 'agent'
on conflict do nothing;

-- agent_can(): active agent AND (per-user override if any, else the agent role default)
create or replace function public.agent_can(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_agent()
     and exists (select 1 from public.profiles pr where pr.id = auth.uid() and pr.is_active)
     and coalesce(
       (select up.granted from public.user_permissions up join public.permissions pm on pm.id = up.permission_id
         where up.user_id = auth.uid() and pm.code = p_code),
       exists (select 1 from public.profiles pr join public.role_permissions rp on rp.role_id = pr.role_id
                join public.permissions pm on pm.id = rp.permission_id where pr.id = auth.uid() and pm.code = p_code))
$$;
-- my_agent_permissions(): for the UI
create or replace function public.my_agent_permissions()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(pm.code order by pm.code), '{}') from public.permissions pm where pm.code like 'agent.%' and public.agent_can(pm.code)
$$;

create or replace function public._audit(p_action text, p_table text, p_record text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, actor_role, action, table_name, record_id, new_data)
  values (auth.uid(), public.current_role_code(), p_action, p_table, p_record, p_data);
end $$;

-- Agents may reach a booking only through their hubs
create or replace function public._agent_booking(p_booking uuid, p_perm text)
returns public.bookings language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if not public.agent_can(p_perm) then raise exception 'forbidden: %', p_perm using errcode = '42501'; end if;
  select * into b from public.bookings where id = p_booking;
  if not found or b.hub_id not in (select public.my_hub_ids()) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return b;
end $$;

-- ---------- Tighten Phase 1 policies: no direct agent writes -------------------------------------------
create or replace function public.can_write_booking(p_booking uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_permission('bookings.manage') or public.has_permission('shipments.update')
$$;
drop policy if exists bookings_agent_insert on public.bookings;
drop policy if exists bookings_agent_update on public.bookings;
drop policy if exists customers_agent_insert on public.customers;
drop policy if exists customers_agent_update on public.customers;
drop policy if exists payments_agent_insert on public.payments;

-- ---------- Storage: private bucket for agent uploads (status photos, delivery photo/signature, field-booking photos).
-- No client policies: uploads and signed URLs go through the server (service role) after the caller is authorised.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agent-uploads', 'agent-uploads', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- ---------- Columns --------------------------------------------------------------------------------
alter table public.profiles add column if not exists address text;
alter table public.booking_requests
  add column if not exists agent_id uuid references public.profiles(id) on delete set null,
  add column if not exists hub_id uuid references public.hubs(id) on delete set null,
  add column if not exists attachments text[] not null default '{}';
create index if not exists booking_requests_agent_idx on public.booking_requests (agent_id, created_at desc);
alter table public.tracking_events add column if not exists photo_path text;
alter table public.shipment_status_history add column if not exists photo_path text;
alter table public.manifests add column if not exists agent_id uuid references public.profiles(id) on delete set null;
alter table public.manifests alter column destination_hub_id drop not null;
alter table public.manifest_boxes add column if not exists added_by uuid references public.profiles(id) on delete set null;

-- agent can read the requests they submitted (status visible), nothing else on that table
create policy booking_requests_agent_read on public.booking_requests for select to authenticated
  using (public.is_agent() and agent_id = auth.uid());

-- agent-submitted bookings keep the agent who brought them in
create or replace function public.trg_booking_from_agent_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.booking_requests;
begin
  if new.source_request_id is not null and new.agent_id is null then
    select * into r from public.booking_requests where id = new.source_request_id;
    if found and r.agent_id is not null then new.agent_id := r.agent_id; end if;
  end if;
  return new;
end $$;
create trigger booking_from_agent_request before insert on public.bookings for each row execute function public.trg_booking_from_agent_request();

-- tell the agent when their field booking is approved / rejected
create or replace function public.trg_notify_agent_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.agent_id is not null and new.status is distinct from old.status and new.status in ('converted','rejected') then
    insert into public.notifications (user_id, type, title, body, data)
    values (new.agent_id, 'request_status',
      case when new.status = 'converted' then 'Field booking approved' else 'Field booking rejected' end,
      new.request_number || coalesce(' — ' || nullif(new.rejected_reason, ''), ''),
      jsonb_build_object('request_id', new.id, 'status', new.status::text));
  end if;
  return new;
end $$;
create trigger notify_agent_request after update on public.booking_requests for each row execute function public.trg_notify_agent_request();

-- ---------- Status mapping: add "received at hub" -------------------------------------------------
create or replace function public._state_box_status(p_state text)
returns public.shipment_status language sql immutable set search_path = '' as $$
  select case p_state when 'booking_confirmed' then 'pending' when 'received_at_hub' then 'received_at_hub' when 'processing' then 'received_at_hub' when 'packed' then 'packed'
    when 'dispatched' then 'manifested' when 'in_transit' then 'in_transit' when 'arrived_at_hub' then 'arrived'
    when 'customs_clearance' then 'customs' when 'out_for_delivery' then 'out_for_delivery' when 'delivered' then 'delivered'
    when 'cancelled' then 'cancelled' end::public.shipment_status
$$;
create or replace function public._state_booking_status(p_state text)
returns public.booking_status language sql immutable set search_path = '' as $$
  select case p_state when 'booking_confirmed' then 'confirmed' when 'received_at_hub' then 'collected' when 'processing' then 'collected' when 'packed' then 'received_at_hub'
    when 'dispatched' then 'received_at_hub' when 'in_transit' then 'in_transit' when 'arrived_at_hub' then 'arrived'
    when 'customs_clearance' then 'arrived' when 'out_for_delivery' then 'out_for_delivery' when 'delivered' then 'delivered'
    when 'on_hold' then 'on_hold' when 'cancelled' then 'cancelled' end::public.booking_status
$$;

-- Who may change the status of this booking? Office (shipments.update) or an agent of the booking's hub.
create or replace function public._require_status_right(p_booking uuid, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_hub uuid;
begin
  if public.has_permission('shipments.update') then return; end if;
  select hub_id into v_hub from public.bookings where id = p_booking;
  if public.is_agent() and v_hub is not null and v_hub in (select public.my_hub_ids())
     and (public.agent_can('agent.status') or (p_state = 'delivered' and public.agent_can('agent.deliver'))) then return; end if;
  raise exception 'forbidden: shipments.update' using errcode = '42501';
end $$;

-- update_shipment_status: now usable by agents (own hub), records a photo, never edits earlier events.
create or replace function public.update_shipment_status(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_bid uuid := (p ->> 'booking_id')::uuid; v_state text := p ->> 'state'; v_note text := nullif(trim(coalesce(p ->> 'note','')),'');
  v_photo text := nullif(p ->> 'photo_path','');
  v_public boolean := coalesce((p ->> 'is_public')::boolean, true);
  v_ids uuid[]; b public.bookings; v_box public.shipment_boxes; v_hub text; v_n int := 0; v_target public.shipment_status;
  v_open int; v_other int; v_desc text; v_hub_id uuid; v_agent boolean := not public.has_permission('shipments.update');
begin
  if v_state not in ('booking_confirmed','received_at_hub','processing','packed','dispatched','in_transit','arrived_at_hub','customs_clearance',
                     'out_for_delivery','delivered','on_hold','cancelled') then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  perform public._require_status_right(v_bid, v_state);
  if v_state = 'cancelled' then raise exception 'use_cancel_booking' using errcode = 'P0001'; end if;
  if v_agent and v_state = 'booking_confirmed' then raise exception 'invalid_state' using errcode = 'P0001'; end if;
  select * into b from public.bookings where id = v_bid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'booking_cancelled' using errcode = 'P0001'; end if;
  if b.status = 'delivered' and v_agent then raise exception 'already_delivered' using errcode = 'P0001'; end if;

  if p ? 'box_ids' and jsonb_typeof(p -> 'box_ids') = 'array' and jsonb_array_length(p -> 'box_ids') > 0 then
    select array_agg(x::uuid) into v_ids from jsonb_array_elements_text(p -> 'box_ids') x;
  end if;
  -- agents always act in the booking's own hub
  v_hub_id := case when v_agent then b.hub_id else coalesce(nullif(p ->> 'hub_id','')::uuid, b.hub_id) end;
  select name into v_hub from public.hubs where id = v_hub_id;
  v_desc := coalesce(v_note, initcap(replace(v_state, '_', ' ')));

  for v_box in select * from public.shipment_boxes
               where booking_id = v_bid and status <> 'cancelled' and (v_ids is null or id = any(v_ids)) loop
    if v_state <> 'on_hold' then
      v_target := public._state_box_status(v_state);
      update public.shipment_boxes set status = v_target, current_hub_id = coalesce(v_hub_id, current_hub_id) where id = v_box.id;
    end if;
    insert into public.tracking_events (shipment_box_id, event_type, description, location, hub_id, is_public, created_by, photo_path)
    values (v_box.id, v_state, v_desc, v_hub, v_hub_id, v_public, auth.uid(), v_photo);
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'no_boxes' using errcode = 'P0001'; end if;

  if v_state = 'on_hold' then
    update public.bookings set status = 'on_hold' where id = v_bid;
    insert into public.shipment_status_history (booking_id, from_status, to_status, note, hub_id, changed_by, photo_path)
    values (v_bid, b.status::text, 'on_hold', v_note, b.hub_id, auth.uid(), v_photo);
  else
    select count(*) into v_open from public.shipment_boxes where booking_id = v_bid and status <> 'cancelled';
    select count(*) into v_other from public.shipment_boxes
      where booking_id = v_bid and status <> 'cancelled' and status <> public._state_box_status(v_state);
    if v_other = 0 or b.status = 'on_hold' then
      update public.bookings set status = public._state_booking_status(v_state),
             delivered_at = case when v_state = 'delivered' and v_other = 0 then now() else delivered_at end
       where id = v_bid;
    end if;
    if v_state = 'delivered' and v_other = 0 then
      perform public.notify_staff('delivery', 'Delivered: ' || b.booking_number, v_note,
        jsonb_build_object('booking_id', v_bid), 'shipments.view');
    end if;
  end if;
  if v_agent then
    perform public._audit('AGENT_STATUS', 'bookings', v_bid::text, jsonb_build_object('state', v_state, 'boxes', v_n, 'note', v_note, 'photo', v_photo));
  end if;
  return jsonb_build_object('updated_boxes', v_n, 'state', v_state);
end $$;

-- ---------- Hub notes ---------------------------------------------------------------------------------
create table public.agent_notes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  hub_id uuid references public.hubs(id) on delete set null,
  author_id uuid references public.profiles(id) on delete set null,
  category text not null check (category in ('shipment_received','packaging_issue','address_issue','delay','customer_unavailable','customs_issue','other')),
  note text not null check (length(trim(note)) between 2 and 1000),
  created_at timestamptz not null default now()
);
create index on public.agent_notes (booking_id, created_at desc);
alter table public.agent_notes enable row level security;
create policy agent_notes_read on public.agent_notes for select to authenticated using (
  public.has_permission('bookings.view') or public.has_permission('bookings.manage')
  or (public.is_agent() and hub_id in (select public.my_hub_ids())));

create or replace function public.add_hub_note(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_bid uuid := (p ->> 'booking_id')::uuid; b public.bookings; v_id uuid; v_cat text := p ->> 'category';
begin
  if public.is_agent() then b := public._agent_booking(v_bid, 'agent.notes');
  else perform public._require('bookings.manage'); select * into b from public.bookings where id = v_bid; end if;
  if b.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  insert into public.agent_notes (booking_id, hub_id, author_id, category, note)
  values (b.id, b.hub_id, auth.uid(), coalesce(v_cat, 'other'), p ->> 'note') returning id into v_id;
  if public.is_agent() and v_cat is distinct from 'shipment_received' then
    perform public.notify_staff('hub_note', 'Hub note: ' || b.booking_number, left(p ->> 'note', 120), jsonb_build_object('booking_id', b.id), 'bookings.view');
  end if;
  perform public._audit('HUB_NOTE', 'agent_notes', v_id::text, jsonb_build_object('booking_id', b.id, 'category', v_cat));
  return jsonb_build_object('id', v_id);
end $$;

-- ---------- Proof of delivery ---------------------------------------------------------------------------
create sequence if not exists public.pod_number_seq;
create table public.delivery_proofs (
  id uuid primary key default gen_random_uuid(),
  proof_number text not null unique default public.gen_code('POD', 'public.pod_number_seq'),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  hub_id uuid references public.hubs(id) on delete set null,
  agent_id uuid references public.profiles(id) on delete set null,
  receiver_name text not null check (length(trim(receiver_name)) >= 2),
  receiver_phone text,
  remarks text,
  photo_path text,
  signature_path text,
  delivered_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.delivery_proofs (booking_id);
alter table public.delivery_proofs enable row level security;
-- append-only: no update/delete policies at all
create policy delivery_proofs_read on public.delivery_proofs for select to authenticated using (
  public.has_permission('bookings.view') or public.has_permission('bookings.manage')
  or (public.is_agent() and hub_id in (select public.my_hub_ids())));

create or replace function public.record_delivery(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_bid uuid := (p ->> 'booking_id')::uuid; b public.bookings; v_id uuid; v_no text; v_at timestamptz := coalesce(nullif(p ->> 'delivered_at','')::timestamptz, now());
begin
  if public.is_agent() then b := public._agent_booking(v_bid, 'agent.deliver');
  else perform public._require('shipments.update'); select * into b from public.bookings where id = v_bid; end if;
  if b.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'booking_cancelled' using errcode = 'P0001'; end if;
  if b.status = 'delivered' then raise exception 'already_delivered' using errcode = 'P0001'; end if;
  if b.status not in ('out_for_delivery','arrived') then raise exception 'invalid_state' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p ->> 'receiver_name', ''))) < 2 then raise exception 'receiver_required' using errcode = 'P0001'; end if;
  if v_at > now() + interval '5 minutes' then raise exception 'invalid_date' using errcode = 'P0001'; end if;
  insert into public.delivery_proofs (booking_id, hub_id, agent_id, receiver_name, receiver_phone, remarks, photo_path, signature_path, delivered_at)
  values (b.id, b.hub_id, auth.uid(), trim(p ->> 'receiver_name'), nullif(trim(coalesce(p ->> 'receiver_phone','')),''), nullif(trim(coalesce(p ->> 'remarks','')),''),
          nullif(p ->> 'photo_path',''), nullif(p ->> 'signature_path',''), v_at)
  returning id, proof_number into v_id, v_no;
  perform public.update_shipment_status(jsonb_build_object('booking_id', b.id, 'state', 'delivered',
     'note', 'Delivered to ' || trim(p ->> 'receiver_name') || coalesce(' — ' || nullif(trim(coalesce(p ->> 'remarks','')),''), ''), 'photo_path', p ->> 'photo_path'));
  perform public._audit('AGENT_DELIVERY', 'delivery_proofs', v_id::text, jsonb_build_object('booking_id', b.id, 'receiver', p ->> 'receiver_name'));
  return jsonb_build_object('id', v_id, 'proof_number', v_no);
end $$;

-- ---------- Field booking ---------------------------------------------------------------------------------
create or replace function public.agent_submit_request(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_hub uuid; v_dest public.destinations; v_mode uuid; v_req public.booking_requests; it jsonb; v_n int := 0;
  v_name text := trim(coalesce(p #>> '{sender,name}','')); v_phone text := trim(coalesce(p #>> '{sender,phone}',''));
  v_boxes int := nullif(p #>> '{shipment,boxes}','')::int; v_w numeric := nullif(p #>> '{shipment,weight_kg}','')::numeric;
begin
  if not public.agent_can('agent.book') then raise exception 'forbidden: agent.book' using errcode = '42501'; end if;
  v_hub := nullif(p ->> 'hub_id','')::uuid;
  if v_hub is null then
    if (select count(*) from public.my_hub_ids()) = 1 then select * into v_hub from public.my_hub_ids() limit 1; else raise exception 'hub_required' using errcode = 'P0001'; end if;
  end if;
  if v_hub not in (select public.my_hub_ids()) then raise exception 'forbidden: hub' using errcode = '42501'; end if;
  if length(v_name) < 2 or length(v_phone) < 6 or length(trim(coalesce(p #>> '{receiver,name}',''))) < 2 or length(trim(coalesce(p #>> '{receiver,phone}',''))) < 6 then
    raise exception 'required' using errcode = 'P0001'; end if;
  if v_boxes is null or v_boxes < 1 or v_boxes > 500 or v_w is null or v_w <= 0 then raise exception 'invalid_boxes' using errcode = 'P0001'; end if;
  select * into v_dest from public.destinations where code = upper(p #>> '{shipment,destination_code}') and is_active;
  if not found then raise exception 'invalid_destination' using errcode = 'P0001'; end if;
  if coalesce(trim(p #>> '{shipment,city}'), '') = '' then raise exception 'invalid_city' using errcode = 'P0001'; end if;
  select id into v_mode from public.shipping_modes where code = p #>> '{shipment,shipping_mode}' and is_active;
  if not found then raise exception 'invalid_shipping_mode' using errcode = 'P0001'; end if;
  if (select count(*) from public.booking_requests where agent_id = auth.uid() and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001'; end if;

  insert into public.booking_requests (customer_name, phone, sender_name, sender_phone, sender_cpr, sender_address, sender_country,
      receiver_name, receiver_phone, receiver_address, receiver_city, destination_id, destination_city_text, box_count, total_weight_kg,
      shipping_mode_id, special_instructions, source, status, agent_id, hub_id, attachments, language)
  values (v_name, v_phone, v_name, v_phone, nullif(trim(coalesce(p #>> '{sender,cpr}','')),''), nullif(trim(coalesce(p #>> '{sender,address}','')),''), 'Bahrain',
      trim(p #>> '{receiver,name}'), trim(p #>> '{receiver,phone}'), nullif(trim(coalesce(p #>> '{receiver,address}','')),''), trim(p #>> '{shipment,city}'),
      v_dest.id, trim(p #>> '{shipment,city}'), v_boxes, v_w, v_mode, nullif(left(trim(coalesce(p ->> 'notes','')), 1000),''), 'agent', 'new', auth.uid(), v_hub,
      coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'attachments','[]'::jsonb)) x), '{}'), 'en')
  returning * into v_req;
  for it in select * from jsonb_array_elements(coalesce(p -> 'items','[]'::jsonb)) loop
    if length(trim(coalesce(it ->> 'name',''))) >= 1 and v_n < 50 then
      insert into public.booking_request_items (request_id, item_type, name, quantity)
      values (v_req.id, 'custom', left(trim(it ->> 'name'), 120), greatest(1, least(9999, coalesce(nullif(it ->> 'quantity','')::int, 1))));
      v_n := v_n + 1;
    end if;
  end loop;
  perform public._audit('AGENT_FIELD_BOOKING', 'booking_requests', v_req.id::text, jsonb_build_object('reference', v_req.request_number, 'hub_id', v_hub));
  return jsonb_build_object('id', v_req.id, 'reference', v_req.request_number);
end $$;

-- ---------- Agent payment collections (pending verification) -----------------------------------------------
create sequence if not exists public.collection_number_seq;
create table public.agent_collections (
  id uuid primary key default gen_random_uuid(),
  collection_number text not null unique default public.gen_code('AC', 'public.collection_number_seq'),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  hub_id uuid references public.hubs(id) on delete set null,
  agent_id uuid not null references public.profiles(id) on delete restrict,
  amount numeric(12,3) not null check (amount > 0),
  method public.payment_method not null,
  reference text,
  note text,
  collected_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  payment_id uuid references public.payments(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.agent_collections (agent_id, created_at desc);
create index on public.agent_collections (status, created_at desc);
alter table public.agent_collections enable row level security;
create policy agent_collections_read on public.agent_collections for select to authenticated using (
  agent_id = auth.uid() or public.has_permission('payments.view') or public.has_permission('payments.verify'));

create or replace function public.agent_record_collection(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_amt numeric := round((p ->> 'amount')::numeric, 3); v_pending numeric; v_id uuid; v_no text; v_method text := coalesce(nullif(p ->> 'method',''), 'cash');
begin
  b := public._agent_booking((p ->> 'booking_id')::uuid, 'agent.payments');
  if v_amt is null or v_amt <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if v_method not in ('cash','bank_transfer','online','cheque','card','other') then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'booking_cancelled' using errcode = 'P0001'; end if;
  select coalesce(sum(amount),0) into v_pending from public.agent_collections where booking_id = b.id and status = 'pending';
  if v_amt + v_pending > b.total - b.amount_paid + 0.0005 then raise exception 'overpayment' using errcode = 'P0001'; end if;
  insert into public.agent_collections (booking_id, hub_id, agent_id, amount, method, reference, note)
  values (b.id, b.hub_id, auth.uid(), v_amt, v_method::public.payment_method, nullif(trim(coalesce(p ->> 'reference','')),''), nullif(trim(coalesce(p ->> 'note','')),''))
  returning id, collection_number into v_id, v_no;
  perform public.notify_staff('agent_collection', 'Collection to verify: ' || b.booking_number, v_no || ' — ' || v_amt::text,
    jsonb_build_object('booking_id', b.id, 'collection_id', v_id), 'payments.verify');
  perform public._audit('AGENT_COLLECTION', 'agent_collections', v_id::text, jsonb_build_object('booking_id', b.id, 'amount', v_amt));
  return jsonb_build_object('id', v_id, 'collection_number', v_no);
end $$;

create or replace function public.verify_agent_collection(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.agent_collections; r jsonb; v_amt numeric;
begin
  perform public._require('payments.verify'); perform public._require('payments.record');
  select * into c from public.agent_collections where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if c.status <> 'pending' then raise exception 'already_reviewed' using errcode = 'P0001'; end if;
  v_amt := coalesce(nullif(p ->> 'amount','')::numeric, c.amount);
  r := public._insert_payment(c.booking_id, null, v_amt, c.method::text, coalesce(c.reference, c.collection_number), 'Collected by agent ' || c.collection_number, 'payment', null);
  update public.agent_collections set status = 'verified', reviewed_by = auth.uid(), reviewed_at = now(), review_note = p ->> 'note', payment_id = (r ->> 'payment_id')::uuid where id = c.id;
  insert into public.notifications (user_id, type, title, body, data) values (c.agent_id, 'collection_status', 'Collection verified', c.collection_number, jsonb_build_object('collection_id', c.id));
  perform public._audit('COLLECTION_VERIFIED', 'agent_collections', c.id::text, jsonb_build_object('amount', v_amt));
  return r;
end $$;

create or replace function public.reject_agent_collection(p_id uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.agent_collections;
begin
  perform public._require('payments.verify');
  update public.agent_collections set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(trim(coalesce(p_note,'')),'')
   where id = p_id and status = 'pending' returning * into c;
  if not found then raise exception 'not_found_or_reviewed' using errcode = 'P0001'; end if;
  insert into public.notifications (user_id, type, title, body, data) values (c.agent_id, 'collection_status', 'Collection rejected', c.collection_number || coalesce(' — ' || nullif(trim(coalesce(p_note,'')),''), ''), jsonb_build_object('collection_id', c.id));
  perform public._audit('COLLECTION_REJECTED', 'agent_collections', c.id::text, jsonb_build_object('note', p_note));
end $$;

-- ---------- Manifests ---------------------------------------------------------------------------------------
create or replace function public._manifest_access(p_manifest uuid, p_must_be_draft boolean)
returns public.manifests language plpgsql security definer set search_path = '' as $$
declare m public.manifests;
begin
  select * into m from public.manifests where id = p_manifest for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if public.is_agent() then
    if not public.agent_can('agent.manifest') or m.origin_hub_id not in (select public.my_hub_ids()) then raise exception 'forbidden: manifest' using errcode = '42501'; end if;
  else perform public._require('shipments.update'); end if;
  if p_must_be_draft and m.status <> 'draft' then raise exception 'manifest_closed' using errcode = 'P0001'; end if;
  return m;
end $$;

create or replace function public.create_manifest(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_hub uuid := nullif(p ->> 'hub_id','')::uuid; v_dest uuid := nullif(p ->> 'destination_hub_id','')::uuid; m public.manifests; v_mode text := nullif(p ->> 'transport_mode','');
begin
  if public.is_agent() then
    if not public.agent_can('agent.manifest') then raise exception 'forbidden: agent.manifest' using errcode = '42501'; end if;
    if v_hub is null and (select count(*) from public.my_hub_ids()) = 1 then select * into v_hub from public.my_hub_ids() limit 1; end if;
    if v_hub is null or v_hub not in (select public.my_hub_ids()) then raise exception 'forbidden: hub' using errcode = '42501'; end if;
  else perform public._require('shipments.update'); if v_hub is null then raise exception 'hub_required' using errcode = 'P0001'; end if; end if;
  if v_dest = v_hub then raise exception 'invalid_hub' using errcode = 'P0001'; end if;
  if v_mode is not null and v_mode not in ('air','sea','land') then raise exception 'invalid_state' using errcode = 'P0001'; end if;
  insert into public.manifests (origin_hub_id, destination_hub_id, transport_mode, transport_reference, notes, created_by, agent_id)
  values (v_hub, v_dest, v_mode, nullif(trim(coalesce(p ->> 'transport_reference','')),''), nullif(trim(coalesce(p ->> 'notes','')),''), auth.uid(), auth.uid()) returning * into m;
  perform public._audit('MANIFEST_CREATED', 'manifests', m.id::text, jsonb_build_object('number', m.manifest_number));
  return jsonb_build_object('id', m.id, 'manifest_number', m.manifest_number);
end $$;

create or replace function public.manifest_add_boxes(p_manifest uuid, p_boxes uuid[])
returns int language plpgsql security definer set search_path = '' as $$
declare m public.manifests; v_box public.shipment_boxes; v_b public.bookings; v_n int := 0;
begin
  m := public._manifest_access(p_manifest, true);
  for v_box in select * from public.shipment_boxes where id = any(p_boxes) loop
    select * into v_b from public.bookings where id = v_box.booking_id;
    if v_b.hub_id is distinct from m.origin_hub_id or v_b.status = 'cancelled' or v_box.status = 'cancelled' then raise exception 'invalid_box' using errcode = 'P0001'; end if;
    if exists (select 1 from public.manifest_boxes mb join public.manifests o on o.id = mb.manifest_id where mb.shipment_box_id = v_box.id and o.id <> m.id and o.status in ('draft','finalized','dispatched')) then
      raise exception 'box_in_other_manifest' using errcode = 'P0001'; end if;
    insert into public.manifest_boxes (manifest_id, shipment_box_id, added_by) values (m.id, v_box.id, auth.uid()) on conflict do nothing;
    if found then v_n := v_n + 1; end if;
  end loop;
  perform public._audit('MANIFEST_ADD', 'manifests', m.id::text, jsonb_build_object('boxes', v_n));
  return v_n;
end $$;

create or replace function public.manifest_remove_box(p_manifest uuid, p_box uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.manifests;
begin
  m := public._manifest_access(p_manifest, true);
  delete from public.manifest_boxes where manifest_id = m.id and shipment_box_id = p_box;
  perform public._audit('MANIFEST_REMOVE', 'manifests', m.id::text, jsonb_build_object('box', p_box));
end $$;

create or replace function public.manifest_dispatch(p_manifest uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.manifests; r record; v_n int := 0;
begin
  m := public._manifest_access(p_manifest, true);
  if not exists (select 1 from public.manifest_boxes where manifest_id = m.id) then raise exception 'no_boxes' using errcode = 'P0001'; end if;
  for r in select sb.booking_id, array_agg(sb.id) as ids from public.manifest_boxes mb join public.shipment_boxes sb on sb.id = mb.shipment_box_id where mb.manifest_id = m.id group by sb.booking_id loop
    perform public.update_shipment_status(jsonb_build_object('booking_id', r.booking_id, 'state', 'dispatched', 'box_ids', to_jsonb(r.ids), 'note', 'Dispatched on manifest ' || m.manifest_number));
    v_n := v_n + 1;
  end loop;
  update public.manifests set status = 'dispatched', dispatched_at = now() where id = m.id;
  perform public._audit('MANIFEST_DISPATCHED', 'manifests', m.id::text, jsonb_build_object('bookings', v_n));
  return jsonb_build_object('manifest_number', m.manifest_number, 'bookings', v_n);
end $$;

create or replace function public.manifest_delete(p_manifest uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.manifests;
begin
  m := public._manifest_access(p_manifest, true);
  delete from public.manifests where id = m.id;
  perform public._audit('MANIFEST_DELETED', 'manifests', m.id::text, jsonb_build_object('number', m.manifest_number));
end $$;

-- ---------- Internal messages -------------------------------------------------------------------------------
create table public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.profiles(id) on delete cascade,   -- the conversation belongs to this agent
  sender_id uuid references public.profiles(id) on delete set null,
  from_office boolean not null,
  subject text,
  body text not null check (length(trim(body)) between 1 and 2000),
  booking_id uuid references public.bookings(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.agent_messages (agent_id, created_at desc);
alter table public.agent_messages enable row level security;
create policy agent_messages_read on public.agent_messages for select to authenticated using (agent_id = auth.uid() or public.has_permission('agents.manage'));

create or replace function public.send_agent_message(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_agent uuid; v_office boolean; v_id uuid; v_book uuid := nullif(p ->> 'booking_id','')::uuid; v_name text;
begin
  if public.is_agent() then
    if not exists (select 1 from public.profiles where id = auth.uid() and is_active) then raise exception 'forbidden' using errcode = '42501'; end if;
    v_agent := auth.uid(); v_office := false;
    if v_book is not null and not exists (select 1 from public.bookings where id = v_book and hub_id in (select public.my_hub_ids())) then v_book := null; end if;
  else
    perform public._require('agents.manage'); v_agent := (p ->> 'agent_id')::uuid; v_office := true;
    if not exists (select 1 from public.agents where profile_id = v_agent) then raise exception 'not_found' using errcode = 'P0001'; end if;
  end if;
  insert into public.agent_messages (agent_id, sender_id, from_office, subject, body, booking_id)
  values (v_agent, auth.uid(), v_office, nullif(left(trim(coalesce(p ->> 'subject','')), 120), ''), trim(p ->> 'body'), v_book) returning id into v_id;
  if v_office then
    insert into public.notifications (user_id, type, title, body, data) values (v_agent, 'agent_message', 'New message from the office', left(p ->> 'body', 120), jsonb_build_object('message_id', v_id));
  else
    select coalesce(full_name, username) into v_name from public.profiles where id = v_agent;
    perform public.notify_staff('agent_message', 'Message from ' || coalesce(v_name, 'agent'), left(p ->> 'body', 120), jsonb_build_object('agent_id', v_agent), 'agents.manage');
  end if;
  perform public._audit('AGENT_MESSAGE', 'agent_messages', v_id::text, jsonb_build_object('agent_id', v_agent, 'from_office', v_office));
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.mark_messages_read(p_agent uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.is_agent() then update public.agent_messages set read_at = now() where agent_id = auth.uid() and from_office and read_at is null;
  else perform public._require('agents.manage'); update public.agent_messages set read_at = now() where agent_id = p_agent and not from_office and read_at is null; end if;
end $$;

-- ---------- Dashboard / hub overview (SECURITY INVOKER: RLS decides what is counted) --------------------------
create or replace function public.agent_dashboard(p_days int default 14)
returns jsonb language plpgsql stable set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Bahrain')::date; k jsonb; d jsonb; n int := least(greatest(coalesce(p_days, 14), 7), 60);
begin
  select jsonb_build_object(
    'today_bookings', count(*) filter (where (b.created_at at time zone 'Asia/Bahrain')::date = v_today),
    'assigned_total', count(*),
    'pending', count(*) filter (where b.status in ('draft','confirmed')),
    'received', count(*) filter (where b.status in ('collected','received_at_hub')),
    'in_transit', count(*) filter (where b.status = 'in_transit'),
    'arrived', count(*) filter (where b.status = 'arrived'),
    'out_for_delivery', count(*) filter (where b.status = 'out_for_delivery'),
    'delivered', count(*) filter (where b.status = 'delivered'),
    'on_hold', count(*) filter (where b.status = 'on_hold'),
    'boxes', coalesce(sum(b.box_count), 0), 'weight_kg', coalesce(sum(b.total_weight_kg), 0),
    'unpaid', count(*) filter (where b.payment_status in ('unpaid','partially_paid')))
  into k from public.bookings b where b.status <> 'cancelled';
  k := k || jsonb_build_object(
    'today_payments', coalesce((select sum(c.amount) from public.agent_collections c where c.status <> 'rejected' and (c.collected_at at time zone 'Asia/Bahrain')::date = v_today), 0),
    'my_pending_collections', (select count(*) from public.agent_collections c where c.status = 'pending' and c.agent_id = auth.uid()),
    'my_requests_pending', (select count(*) from public.booking_requests r where r.agent_id = auth.uid() and r.status = 'new'),
    'unread_messages', (select count(*) from public.agent_messages m where m.agent_id = auth.uid() and m.from_office and m.read_at is null));
  select jsonb_agg(jsonb_build_object('day', g.day,
      'bookings', (select count(*) from public.bookings b where b.status <> 'cancelled' and (b.created_at at time zone 'Asia/Bahrain')::date = g.day),
      'delivered', (select count(*) from public.bookings b where b.status = 'delivered' and (b.delivered_at at time zone 'Asia/Bahrain')::date = g.day),
      'updates', (select count(*) from public.tracking_events t where (t.occurred_at at time zone 'Asia/Bahrain')::date = g.day),
      'collected', coalesce((select sum(c.amount) from public.agent_collections c where c.status <> 'rejected' and (c.collected_at at time zone 'Asia/Bahrain')::date = g.day), 0)) order by g.day)
  into d from (select (v_today - s)::date as day from generate_series(n - 1, 0, -1) s) g;
  return k || jsonb_build_object('daily', coalesce(d, '[]'::jsonb));
end $$;

create or replace function public.hub_overview()
returns table (hub_id uuid, code text, name text, country text, country_code text, city text, address text, phone text, email text, is_active boolean,
               agents int, active_shipments int, deliveries int, pending_manifests int, boxes bigint, weight_kg numeric, revenue numeric, outstanding numeric)
language sql stable set search_path = '' as $$
  select h.id, h.code, h.name, d.name_en, d.code::text, c.name_en, h.address, h.phone, h.email::text, h.is_active,
    (select count(distinct ag) from (select ah.agent_id ag from public.agent_hubs ah where ah.hub_id = h.id
        union select a.profile_id from public.agents a where a.is_all_hubs) x)::int,
    (select count(*) from public.bookings b where b.hub_id = h.id and b.status not in ('delivered','cancelled','draft'))::int,
    (select count(*) from public.bookings b where b.hub_id = h.id and b.status = 'delivered')::int,
    (select count(*) from public.manifests m where m.origin_hub_id = h.id and m.status in ('draft','finalized'))::int,
    coalesce((select sum(b.box_count) from public.bookings b where b.hub_id = h.id and b.status <> 'cancelled'), 0),
    coalesce((select sum(b.total_weight_kg) from public.bookings b where b.hub_id = h.id and b.status <> 'cancelled'), 0),
    coalesce((select sum(b.total) from public.bookings b where b.hub_id = h.id and b.status <> 'cancelled'), 0),
    coalesce((select sum(b.total - b.amount_paid) from public.bookings b where b.hub_id = h.id and b.status <> 'cancelled'), 0)
  from public.hubs h join public.destinations d on d.id = h.destination_id left join public.cities c on c.id = h.city_id
  order by d.sort_order, h.code
$$;

-- ---------- Audit triggers on the new tables ------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['agent_notes','delivery_proofs','agent_collections','manifests','manifest_boxes','tracking_events','agent_messages'] loop
    if not exists (select 1 from pg_trigger where tgrelid = ('public.' || t)::regclass and tgname = 'audit_row_change') then
      execute format('create trigger audit_row_change after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t);
    end if;
  end loop;
end $$;

-- ---------- Table grants: read-only for clients; every write goes through the functions above ------------------
grant select on public.agent_notes, public.delivery_proofs, public.agent_collections, public.agent_messages to authenticated;
grant all on public.agent_notes, public.delivery_proofs, public.agent_collections, public.agent_messages to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ---------- Execution rights --------------------------------------------------------------------------------------
revoke all on function
  public.add_hub_note(jsonb), public.record_delivery(jsonb), public.agent_submit_request(jsonb), public.agent_record_collection(jsonb),
  public.verify_agent_collection(jsonb), public.reject_agent_collection(uuid, text), public.create_manifest(jsonb), public.manifest_add_boxes(uuid, uuid[]),
  public.manifest_remove_box(uuid, uuid), public.manifest_dispatch(uuid), public.manifest_delete(uuid), public.send_agent_message(jsonb),
  public.mark_messages_read(uuid), public.agent_dashboard(int), public.hub_overview(), public.agent_can(text), public.my_agent_permissions(),
  public.update_shipment_status(jsonb), public._audit(text, text, text, jsonb), public._agent_booking(uuid, text), public._manifest_access(uuid, boolean), public._require_status_right(uuid, text)
  from public, anon;
grant execute on function
  public.add_hub_note(jsonb), public.record_delivery(jsonb), public.agent_submit_request(jsonb), public.agent_record_collection(jsonb),
  public.verify_agent_collection(jsonb), public.reject_agent_collection(uuid, text), public.create_manifest(jsonb), public.manifest_add_boxes(uuid, uuid[]),
  public.manifest_remove_box(uuid, uuid), public.manifest_dispatch(uuid), public.manifest_delete(uuid), public.send_agent_message(jsonb),
  public.mark_messages_read(uuid), public.agent_dashboard(int), public.hub_overview(), public.agent_can(text), public.my_agent_permissions(),
  public.update_shipment_status(jsonb) to authenticated;
revoke execute on function public._audit(text, text, text, jsonb), public._agent_booking(uuid, text), public._manifest_access(uuid, boolean), public._require_status_right(uuid, text) from authenticated;
