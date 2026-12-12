-- Public tracking: group identical per-box updates into a single timeline line. Safe to re-run; no data changed.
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
    -- one line per distinct update (same text/place/minute), not one per box
    select 'update', min(te.occurred_at), te.description, coalesce(te.location, hb.name)
      from public.tracking_events te join public.shipment_boxes sb on sb.id = te.shipment_box_id
      left join public.hubs hb on hb.id = te.hub_id
      where sb.booking_id = v_bk.id and te.is_public
      group by te.description, coalesce(te.location, hb.name), date_trunc('minute', te.occurred_at)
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
