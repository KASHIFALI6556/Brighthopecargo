-- =====================================================================
-- PHASE 2 — server-side functions
--   submit_booking_request()   service_role only (called by the Next.js API route after zod validation)
--   submit_payment_proof()     service_role only
--   track_lookup()             anon + authenticated; returns MASKED public data only
-- =====================================================================

-- ---------- Booking request submission (atomic, idempotent) ----------------
create or replace function public.submit_booking_request(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_key   uuid := (p ->> 'idempotency_key')::uuid;
  v_phone text := p #>> '{sender,phone}';
  v_dest  public.destinations;
  v_city  public.cities;
  v_size  uuid; v_mode uuid;
  v_req   public.booking_requests;
  v_old   public.booking_requests;
  it jsonb; v_type text; v_qty int; v_name text; v_price numeric; v_cat text; v_ref uuid;
  v_n int := 0; v_cargo int := 0;
  v_shop boolean; v_cust uuid; v_order public.orders; v_sub numeric;
begin
  select * into v_old from public.booking_requests where idempotency_key = v_key;
  if found then
    return jsonb_build_object('reference', v_old.request_number, 'created_at', v_old.created_at, 'duplicate', true);
  end if;

  if (select count(*) from public.booking_requests
      where sender_phone = v_phone and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  select * into v_dest from public.destinations
    where code = upper(p #>> '{shipment,destination_code}') and accepts_bookings and is_active;
  if not found then raise exception 'invalid_destination' using errcode = 'P0001'; end if;

  if nullif(p #>> '{shipment,destination_city_id}', '') is not null then
    select * into v_city from public.cities
      where id = (p #>> '{shipment,destination_city_id}')::uuid and destination_id = v_dest.id and is_active;
    if not found then raise exception 'invalid_city' using errcode = 'P0001'; end if;
  elsif coalesce(trim(p #>> '{shipment,destination_city_text}'), '') = '' then
    raise exception 'invalid_city' using errcode = 'P0001';
  end if;

  select id into v_size from public.box_sizes where code = p #>> '{shipment,box_size}' and is_active;
  if not found then raise exception 'invalid_box_size' using errcode = 'P0001'; end if;
  select id into v_mode from public.shipping_modes where code = p #>> '{shipment,shipping_mode}' and is_active;
  if not found then raise exception 'invalid_shipping_mode' using errcode = 'P0001'; end if;

  if jsonb_typeof(p -> 'items') is distinct from 'array' or jsonb_array_length(p -> 'items') > 100 then
    raise exception 'invalid_items' using errcode = 'P0001';
  end if;

  insert into public.booking_requests (
    idempotency_key, language, customer_name, phone, email, destination_id, pickup_address, description, estimated_weight_kg,
    sender_name, sender_phone, sender_cpr, sender_address, sender_country, sender_email,
    receiver_name, receiver_phone, receiver_address, receiver_city, receiver_village, receiver_district, receiver_landmark, receiver_police_station,
    destination_city_id, destination_city_text, box_count, total_weight_kg, box_size_id, shipping_mode_id, special_instructions)
  values (
    v_key, nullif(p ->> 'language', ''), p #>> '{sender,name}', v_phone, nullif(p #>> '{sender,email}', ''), v_dest.id,
    p #>> '{sender,address}', nullif(p #>> '{shipment,special_instructions}', ''), (p #>> '{shipment,total_weight_kg}')::numeric,
    p #>> '{sender,name}', v_phone, p #>> '{sender,cpr}', p #>> '{sender,address}', p #>> '{sender,country}', nullif(p #>> '{sender,email}', ''),
    p #>> '{receiver,name}', p #>> '{receiver,phone}', p #>> '{receiver,address}', p #>> '{receiver,city}',
    nullif(p #>> '{receiver,village}', ''), p #>> '{receiver,district}', nullif(p #>> '{receiver,landmark}', ''), nullif(p #>> '{receiver,police_station}', ''),
    v_city.id, nullif(trim(coalesce(p #>> '{shipment,destination_city_text}', '')), ''),
    (p #>> '{shipment,box_count}')::int, (p #>> '{shipment,total_weight_kg}')::numeric, v_size, v_mode,
    nullif(p #>> '{shipment,special_instructions}', ''))
  on conflict (idempotency_key) do nothing
  returning * into v_req;

  if v_req.id is null then   -- lost a race with an identical submission
    select * into v_old from public.booking_requests where idempotency_key = v_key;
    return jsonb_build_object('reference', v_old.request_number, 'created_at', v_old.created_at, 'duplicate', true);
  end if;

  for it in select * from jsonb_array_elements(p -> 'items') loop
    v_n := v_n + 1;
    v_type := it ->> 'type';
    v_qty := (it ->> 'quantity')::int;
    if v_qty is null or v_qty < 1 or v_qty > 9999 then raise exception 'invalid_quantity' using errcode = 'P0001'; end if;
    v_price := null; v_cat := null; v_ref := null;

    if v_type = 'cargo' then
      select ci.id, ci.name_en, c.slug into v_ref, v_name, v_cat
        from public.cargo_items ci join public.cargo_item_categories c on c.id = ci.category_id
        where ci.id = (it ->> 'id')::uuid and ci.is_active and c.is_active;
      if v_ref is null then raise exception 'invalid_item' using errcode = 'P0001'; end if;
      v_cargo := v_cargo + 1;
    elsif v_type = 'custom' then
      v_name := trim(coalesce(it ->> 'name', ''));
      if length(v_name) < 1 or length(v_name) > 100 then raise exception 'invalid_item' using errcode = 'P0001'; end if;
      v_cat := 'custom'; v_cargo := v_cargo + 1;
    elsif v_type = 'product' then
      select p2.id, p2.name_en, p2.price into v_ref, v_name, v_price from public.products p2
        where p2.id = (it ->> 'id')::uuid and p2.is_active;
      if v_ref is null then raise exception 'invalid_item' using errcode = 'P0001'; end if;
      v_cat := 'product';
    elsif v_type = 'packing' then
      select s.id, s.name_en, s.price into v_ref, v_name, v_price from public.services s
        where s.id = (it ->> 'id')::uuid and s.kind = 'packing' and s.show_in_cart and s.is_active;
      if v_ref is null then raise exception 'invalid_item' using errcode = 'P0001'; end if;
      v_cat := 'packing';
    else
      raise exception 'invalid_item' using errcode = 'P0001';
    end if;

    insert into public.booking_request_items (request_id, item_type, ref_id, category, name, quantity, unit_price, notes)
    values (v_req.id, v_type, v_ref, v_cat, v_name, v_qty, v_price, nullif(left(trim(coalesce(it ->> 'notes', '')), 300), ''));
  end loop;

  if v_cargo = 0 then raise exception 'no_cargo_items' using errcode = 'P0001'; end if;

  -- Optional: real product orders, only when the owner has switched shop sales on.
  select coalesce((value)::text = 'true', false) into v_shop from public.company_settings where key = 'shop_sales_enabled';
  select coalesce(sum(unit_price * quantity), 0) into v_sub from public.booking_request_items
    where request_id = v_req.id and item_type = 'product' and unit_price is not null;
  if coalesce(v_shop, false) and v_sub > 0 then
    select id into v_cust from public.customers where phone = v_phone order by created_at limit 1;
    if v_cust is null then
      insert into public.customers (full_name, phone, email, address)
      values (p #>> '{sender,name}', v_phone, nullif(p #>> '{sender,email}', ''), p #>> '{sender,address}') returning id into v_cust;
    end if;
    insert into public.orders (customer_id, subtotal, total, shipping_name, shipping_phone, shipping_address, notes)
    values (v_cust, v_sub, v_sub, p #>> '{sender,name}', v_phone, p #>> '{sender,address}', 'Created with booking request ' || v_req.request_number)
    returning * into v_order;
    insert into public.order_items (order_id, product_id, product_name, sku, quantity, unit_price)
      select v_order.id, i.ref_id, i.name, (select sku from public.products where id = i.ref_id), i.quantity, i.unit_price
      from public.booking_request_items i where i.request_id = v_req.id and i.item_type = 'product' and i.unit_price is not null;
    update public.booking_requests set order_id = v_order.id where id = v_req.id;
  end if;

  return jsonb_build_object('reference', v_req.request_number, 'created_at', v_req.created_at, 'duplicate', false,
                            'order_number', v_order.order_number);
end $$;

-- ---------- Payment proof intake ---------------------------------------------
create or replace function public.submit_payment_proof(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_key uuid := (p ->> 'idempotency_key')::uuid;
  v_ref text := upper(trim(p ->> 'booking_ref'));
  v_bk uuid; v_rq uuid; v_row public.payment_proof_submissions;
begin
  select id into v_bk from public.bookings where booking_number = v_ref;
  if v_bk is null then
    select booking_id into v_bk from public.shipment_boxes where tracking_number = v_ref;
  end if;
  select id into v_rq from public.booking_requests where request_number = v_ref;
  if v_rq is null and v_bk is not null then
    select id into v_rq from public.booking_requests where converted_booking_id = v_bk limit 1;
  end if;

  insert into public.payment_proof_submissions
    (idempotency_key, booking_ref, booking_request_id, booking_id, customer_name, amount, currency,
     transaction_reference, storage_path, file_name, mime_type, notes)
  values (v_key, trim(p ->> 'booking_ref'), v_rq, v_bk, p ->> 'customer_name', (p ->> 'amount')::numeric,
          coalesce(nullif(p ->> 'currency', ''), 'BHD'), nullif(p ->> 'transaction_reference', ''),
          p ->> 'storage_path', p ->> 'file_name', p ->> 'mime_type', nullif(p ->> 'notes', ''))
  on conflict (idempotency_key) do nothing
  returning * into v_row;

  if v_row.id is null then
    select * into v_row from public.payment_proof_submissions where idempotency_key = v_key;
    return jsonb_build_object('submission_number', v_row.submission_number, 'matched', v_row.booking_request_id is not null or v_row.booking_id is not null, 'duplicate', true);
  end if;
  return jsonb_build_object('submission_number', v_row.submission_number, 'matched', v_rq is not null or v_bk is not null, 'duplicate', false);
end $$;

-- ---------- Public tracking -----------------------------------------------------
create or replace function public.mask_name(p text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(string_agg(left(w, 1) || repeat('*', least(greatest(length(w) - 1, 0), 4)), ' ' order by n), '')
  from unnest(regexp_split_to_array(trim(coalesce(p, '')), '\s+')) with ordinality as t(w, n) where w <> ''
$$;

create or replace function public.public_status_rank(s text)
returns int language sql immutable set search_path = '' as $$
  select case s when 'booking_received' then 1 when 'booking_confirmed' then 2 when 'processing' then 3 when 'packed' then 4
    when 'dispatched' then 5 when 'in_transit' then 6 when 'arrived_at_hub' then 7 when 'customs_clearance' then 8
    when 'out_for_delivery' then 9 when 'delivered' then 10 else 0 end
$$;

create or replace function public.box_public_status(s public.shipment_status)
returns text language sql immutable set search_path = '' as $$
  select case s when 'pending' then 'processing' when 'received_at_hub' then 'processing' when 'packed' then 'packed'
    when 'manifested' then 'dispatched' when 'in_transit' then 'in_transit' when 'customs' then 'customs_clearance'
    when 'arrived' then 'arrived_at_hub' when 'out_for_delivery' then 'out_for_delivery' when 'delivered' then 'delivered'
    when 'returned' then 'on_hold' when 'lost' then 'on_hold' when 'cancelled' then 'cancelled' end
$$;

create or replace function public.booking_public_status(s public.booking_status)
returns text language sql immutable set search_path = '' as $$
  select case s when 'draft' then 'booking_received' when 'confirmed' then 'booking_confirmed' when 'collected' then 'processing'
    when 'received_at_hub' then 'processing' when 'in_transit' then 'in_transit' when 'arrived' then 'arrived_at_hub'
    when 'out_for_delivery' then 'out_for_delivery' when 'delivered' then 'delivered' when 'cancelled' then 'cancelled'
    when 'on_hold' then 'on_hold' end
$$;

create or replace function public.track_lookup(p_query text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  q text := upper(trim(coalesce(p_query, '')));
  v_box public.shipment_boxes; v_bk public.bookings; v_req public.booking_requests;
  v_rank int := 0; v_box_rank int; v_status text; v_matched text;
  v_boxes int; v_weight numeric; v_timeline jsonb; v_dest jsonb; v_city text; v_dest_id uuid;
  v_sender text; v_receiver text; v_latest timestamptz;
  v_ranks text[] := array['booking_received','booking_confirmed','processing','packed','dispatched','in_transit',
                          'arrived_at_hub','customs_clearance','out_for_delivery','delivered'];
begin
  if length(q) < 4 or length(q) > 40 then return null; end if;

  select * into v_box from public.shipment_boxes where tracking_number = q;
  if v_box.id is not null then
    v_matched := v_box.tracking_number;
    select * into v_bk from public.bookings where id = v_box.booking_id;
  else
    select * into v_bk from public.bookings where booking_number = q;
  end if;

  if v_bk.id is not null then
    select * into v_req from public.booking_requests where converted_booking_id = v_bk.id order by created_at limit 1;
  else
    select * into v_req from public.booking_requests where request_number = q and status <> 'spam';
    if v_req.converted_booking_id is not null then      -- request already became a booking: show the live booking
      select * into v_bk from public.bookings where id = v_req.converted_booking_id;
    end if;
  end if;
  if v_bk.id is null and v_req.id is null then return null; end if;

  -- names (masked) ------------------------------------------------------------
  v_sender   := public.mask_name(coalesce(v_req.sender_name, (select full_name from public.customers where id = v_bk.customer_id)));
  v_receiver := public.mask_name(coalesce(v_bk.receiver_name, v_req.receiver_name));

  -- destination ---------------------------------------------------------------
  v_dest_id := coalesce(v_bk.destination_id, v_req.destination_id);
  select jsonb_build_object('en', name_en, 'ar', name_ar, 'ur', name_ur) into v_dest from public.destinations where id = v_dest_id;
  select coalesce(
      (select name_en from public.cities where id = coalesce(v_bk.destination_city_id, v_req.destination_city_id)),
      v_req.destination_city_text) into v_city;

  -- boxes / weight ------------------------------------------------------------
  select count(*), sum(weight_kg) into v_boxes, v_weight from public.shipment_boxes where booking_id = v_bk.id;
  if coalesce(v_boxes, 0) = 0 then v_boxes := v_req.box_count; end if;
  if v_weight is null then v_weight := v_req.total_weight_kg; end if;

  -- status ----------------------------------------------------------------------
  if v_bk.id is not null then
    if v_bk.status = 'cancelled' then v_status := 'cancelled';
    elsif v_bk.status = 'on_hold' or exists (select 1 from public.shipment_boxes where booking_id = v_bk.id and status in ('returned', 'lost')) then v_status := 'on_hold';
    end if;
    if v_status is null then
      select min(public.public_status_rank(public.box_public_status(status))) into v_box_rank
        from public.shipment_boxes where booking_id = v_bk.id and status <> 'cancelled';
      v_rank := greatest(public.public_status_rank(public.booking_public_status(v_bk.status)), coalesce(v_box_rank, 0));
    end if;
  else
    if v_req.status = 'rejected' then v_status := 'cancelled'; else v_rank := 1; end if;
  end if;
  if v_status is null then v_status := v_ranks[greatest(v_rank, 1)]; end if;

  -- timeline (newest first) ---------------------------------------------------------
  select coalesce(jsonb_agg(jsonb_build_object('status', status, 'at', at, 'note', note, 'location', location) order by at desc), '[]'::jsonb)
    into v_timeline
  from (
    select 'booking_received'::text as status, v_req.created_at as at, null::text as note, null::text as location where v_req.id is not null
    union all
    select 'booking_confirmed', v_bk.created_at, null, null where v_bk.id is not null and v_bk.status <> 'draft'
    union all
    select public.box_public_status(h.to_status::public.shipment_status), min(h.created_at), null, max(hb.name)
      from public.shipment_status_history h left join public.hubs hb on hb.id = h.hub_id
      where h.booking_id = v_bk.id group by 1
    union all
    select 'update', te.occurred_at, te.description, coalesce(te.location, hb.name)
      from public.tracking_events te join public.shipment_boxes sb on sb.id = te.shipment_box_id
      left join public.hubs hb on hb.id = te.hub_id
      where sb.booking_id = v_bk.id and te.is_public
  ) ev;
  v_latest := (v_timeline -> 0 ->> 'at')::timestamptz;

  return jsonb_build_object(
    'found', true,
    'reference', v_req.request_number,
    'booking_number', v_bk.booking_number,
    'matched_tracking', v_matched,
    'booked_at', coalesce(v_req.created_at, v_bk.created_at),
    'sender', v_sender, 'receiver', v_receiver,
    'destination', v_dest, 'destination_city', v_city,
    'boxes', v_boxes, 'weight_kg', v_weight,
    'status', v_status, 'status_at', coalesce(v_latest, v_req.created_at, v_bk.created_at),
    'estimated_delivery', v_bk.estimated_delivery_date,
    'timeline', v_timeline);
end $$;

-- ---------- Execution rights ----------------------------------------------------------
revoke all on function public.submit_booking_request(jsonb), public.submit_payment_proof(jsonb) from public, anon, authenticated;
grant execute on function public.submit_booking_request(jsonb), public.submit_payment_proof(jsonb) to service_role;
revoke all on function public.track_lookup(text) from public;
grant execute on function public.track_lookup(text) to anon, authenticated, service_role;
