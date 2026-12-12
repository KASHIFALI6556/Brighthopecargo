-- =====================================================================
-- PHASE 3 — office functions. All mutating functions check permissions inside the database
-- (SECURITY DEFINER + _require), so the rules hold no matter which client calls them.
-- =====================================================================
alter table public.orders add column if not exists amount_paid numeric(12,3) not null default 0 check (amount_paid >= 0);

create or replace function public._require(p_perm text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_permission(p_perm) then
    raise exception 'forbidden: % required', p_perm using errcode = '42501';
  end if;
end $$;
revoke all on function public._require(text) from public, anon;
grant execute on function public._require(text) to authenticated, service_role;

-- ---------- Receipt maths (single source of truth; TS mirror in lib/admin/calc.ts) -------------
create or replace function public.calc_receipt(
  p_weight numeric, p_rate numeric, p_insurance numeric, p_packing numeric,
  p_additional numeric, p_discount numeric, p_vat_percent numeric, p_paid numeric)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare base numeric; sub numeric; taxable numeric; vat numeric; grand numeric;
  w numeric := round(coalesce(p_weight,0), 3); rate numeric := round(coalesce(p_rate,0), 3);
  ins numeric := round(coalesce(p_insurance,0), 3); pack numeric := round(coalesce(p_packing,0), 3);
  adds numeric := round(coalesce(p_additional,0), 3); disc numeric := round(coalesce(p_discount,0), 3);
  paid numeric := round(coalesce(p_paid,0), 3);
begin
  -- every input is first rounded to 3 decimals (the precision of the columns), exactly like the TS mirror
  base := round(w * rate, 3);
  sub := base + ins + pack;
  taxable := sub + adds - disc;
  if taxable < 0 then raise exception 'discount_exceeds_total' using errcode = 'P0001'; end if;
  vat := round(taxable * coalesce(p_vat_percent,0) / 100, 3);
  grand := taxable + vat;
  return jsonb_build_object('base', base, 'subtotal', sub, 'taxable', taxable, 'vat', vat,
                            'grand', grand, 'paid', paid, 'balance', grand - paid);
end $$;
grant execute on function public.calc_receipt(numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) to authenticated, service_role;

-- ---------- Payment aggregation ----------------------------------------------------------------
create or replace function public.refresh_booking_payment(p_booking uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_paid numeric; v_refunds numeric; v_total numeric; v_status public.payment_status;
begin
  select coalesce(sum(amount) filter (where kind = 'payment' and status = 'paid'), 0),
         coalesce(sum(amount) filter (where kind = 'refund'), 0)
    into v_paid, v_refunds from public.payments where booking_id = p_booking;
  select total into v_total from public.bookings where id = p_booking;
  v_paid := v_paid - v_refunds;
  v_status := case
    when v_paid <= 0 and v_refunds > 0 then 'refunded'
    when v_paid <= 0 then 'unpaid'
    when v_paid >= v_total then 'paid'
    else 'partially_paid' end;
  update public.bookings set amount_paid = greatest(v_paid, 0), payment_status = v_status where id = p_booking;
end $$;

create or replace function public.refresh_order_payment(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_paid numeric; v_refunds numeric; v_total numeric; v_status public.payment_status;
begin
  select coalesce(sum(amount) filter (where kind = 'payment' and status = 'paid'), 0),
         coalesce(sum(amount) filter (where kind = 'refund'), 0)
    into v_paid, v_refunds from public.payments where order_id = p_order;
  select total into v_total from public.orders where id = p_order;
  v_paid := v_paid - v_refunds;
  v_status := case when v_paid <= 0 and v_refunds > 0 then 'refunded' when v_paid <= 0 then 'unpaid'
                   when v_paid >= v_total then 'paid' else 'partially_paid' end;
  update public.orders set amount_paid = greatest(v_paid, 0), payment_status = v_status where id = p_order;
end $$;

create or replace function public.trg_payments_apply()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    if old.booking_id is not null then perform public.refresh_booking_payment(old.booking_id); end if;
    if old.order_id is not null then perform public.refresh_order_payment(old.order_id); end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if new.booking_id is not null then perform public.refresh_booking_payment(new.booking_id); end if;
    if new.order_id is not null then perform public.refresh_order_payment(new.order_id); end if;
  end if;
  return null;
end $$;
create trigger payments_apply after insert or update or delete on public.payments
  for each row execute function public.trg_payments_apply();

create or replace function public._vat_number()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(value #>> '{}', '2200145274000002') from public.company_settings where key = 'vat_number'
$$;

-- Insert a payment or refund (caller has already passed the permission check)
create or replace function public._insert_payment(
  p_booking uuid, p_order uuid, p_amount numeric, p_method text, p_reference text,
  p_note text, p_kind text, p_proof uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_total numeric; v_paid numeric; v_cust uuid; v_cur char(3); v_pay public.payments; v_rc public.receipts;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if (p_booking is null) = (p_order is null) then raise exception 'booking_or_order_required' using errcode = 'P0001'; end if;

  if p_booking is not null then
    select total, amount_paid, customer_id, currency into v_total, v_paid, v_cust, v_cur
      from public.bookings where id = p_booking for update;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  else
    select total, amount_paid, customer_id, currency into v_total, v_paid, v_cust, v_cur
      from public.orders where id = p_order for update;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  end if;

  if p_kind = 'payment' and p_amount > (v_total - v_paid) + 0.0005 then
    raise exception 'overpayment' using errcode = 'P0001';
  end if;
  if p_kind = 'refund' and p_amount > v_paid + 0.0005 then
    raise exception 'refund_exceeds_paid' using errcode = 'P0001';
  end if;

  insert into public.payments (booking_id, order_id, customer_id, amount, currency, method, status, reference,
                               paid_at, received_by, kind, note, proof_submission_id)
  values (p_booking, p_order, v_cust, p_amount, v_cur, p_method::public.payment_method,
          (case when p_kind = 'refund' then 'refunded' else 'paid' end)::public.payment_status,
          nullif(trim(coalesce(p_reference,'')), ''), now(), auth.uid(), p_kind, nullif(trim(coalesce(p_note,'')), ''), p_proof)
  returning * into v_pay;

  insert into public.receipts (payment_id, booking_id, order_id, total, vat_number, issued_by, kind)
  values (v_pay.id, p_booking, p_order, p_amount, public._vat_number(), auth.uid(), p_kind)
  returning * into v_rc;

  return jsonb_build_object('payment_id', v_pay.id, 'payment_number', v_pay.payment_number,
                            'receipt_id', v_rc.id, 'receipt_number', v_rc.receipt_number);
end $$;
revoke all on function public._insert_payment(uuid,uuid,numeric,text,text,text,text,uuid) from public, anon, authenticated;

create or replace function public._payment_summary(p_booking uuid, p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when p_booking is not null
    then (select jsonb_build_object('total', total, 'amount_paid', amount_paid, 'balance', total - amount_paid, 'payment_status', payment_status) from public.bookings where id = p_booking)
    else (select jsonb_build_object('total', total, 'amount_paid', amount_paid, 'balance', total - amount_paid, 'payment_status', payment_status) from public.orders where id = p_order) end
$$;
revoke all on function public._payment_summary(uuid, uuid) from public, anon, authenticated;

create or replace function public.record_payment(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_b uuid := nullif(p ->> 'booking_id','')::uuid; v_o uuid := nullif(p ->> 'order_id','')::uuid;
begin
  perform public._require('payments.record');
  r := public._insert_payment(v_b, v_o, (p ->> 'amount')::numeric, coalesce(p ->> 'method','cash'),
                              p ->> 'reference', p ->> 'note', 'payment', null);
  return r || public._payment_summary(v_b, v_o);
end $$;

create or replace function public.record_refund(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_b uuid := nullif(p ->> 'booking_id','')::uuid; v_o uuid := nullif(p ->> 'order_id','')::uuid;
begin
  perform public._require('payments.refund');
  r := public._insert_payment(v_b, v_o, (p ->> 'amount')::numeric, coalesce(p ->> 'method','cash'),
                              p ->> 'reference', p ->> 'note', 'refund', null);
  return r || public._payment_summary(v_b, v_o);
end $$;

-- ---------- Customer payment proofs ---------------------------------------------------------------
create or replace function public.link_proof_to_booking(p_submission uuid, p_booking uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._require('payments.verify');
  update public.payment_proof_submissions set booking_id = p_booking where id = p_submission and status = 'pending';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
end $$;

create or replace function public.verify_payment_proof(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (p ->> 'submission_id')::uuid; s public.payment_proof_submissions; v_amount numeric; r jsonb;
begin
  perform public._require('payments.verify');
  perform public._require('payments.record');
  select * into s from public.payment_proof_submissions where id = v_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if s.status <> 'pending' then raise exception 'already_reviewed' using errcode = 'P0001'; end if;
  if s.booking_id is null then raise exception 'link_booking_first' using errcode = 'P0001'; end if;
  v_amount := coalesce(nullif(p ->> 'amount','')::numeric, s.amount);
  r := public._insert_payment(s.booking_id, null, v_amount, coalesce(p ->> 'method','bank_transfer'),
                              coalesce(s.transaction_reference, s.submission_number), p ->> 'note', 'payment', s.id);
  update public.payment_proof_submissions
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), review_note = p ->> 'note',
         payment_id = (r ->> 'payment_id')::uuid
   where id = v_id;
  return r || public._payment_summary(s.booking_id, null);
end $$;

create or replace function public.reject_payment_proof(p_submission uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._require('payments.verify');
  update public.payment_proof_submissions
     set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(trim(coalesce(p_note,'')), '')
   where id = p_submission and status = 'pending';
  if not found then raise exception 'not_found_or_reviewed' using errcode = 'P0001'; end if;
end $$;

-- ---------- Booking requests -------------------------------------------------------------------------
create or replace function public.update_request(p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.booking_requests;
begin
  perform public._require('requests.approve');
  select * into r from public.booking_requests where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.status in ('converted','rejected','spam') then raise exception 'request_closed' using errcode = 'P0001'; end if;
  update public.booking_requests set
    sender_name = coalesce(nullif(trim(p ->> 'sender_name'),''), sender_name),
    customer_name = coalesce(nullif(trim(p ->> 'sender_name'),''), customer_name),
    sender_phone = coalesce(nullif(trim(p ->> 'sender_phone'),''), sender_phone),
    phone = coalesce(nullif(trim(p ->> 'sender_phone'),''), phone),
    sender_cpr = case when p ? 'sender_cpr' then nullif(trim(p ->> 'sender_cpr'),'') else sender_cpr end,
    sender_address = case when p ? 'sender_address' then nullif(trim(p ->> 'sender_address'),'') else sender_address end,
    sender_email = case when p ? 'sender_email' then nullif(trim(p ->> 'sender_email'),'') else sender_email end,
    receiver_name = coalesce(nullif(trim(p ->> 'receiver_name'),''), receiver_name),
    receiver_phone = coalesce(nullif(trim(p ->> 'receiver_phone'),''), receiver_phone),
    receiver_address = coalesce(nullif(trim(p ->> 'receiver_address'),''), receiver_address),
    receiver_city = coalesce(nullif(trim(p ->> 'receiver_city'),''), receiver_city),
    receiver_village = case when p ? 'receiver_village' then nullif(trim(p ->> 'receiver_village'),'') else receiver_village end,
    receiver_district = case when p ? 'receiver_district' then nullif(trim(p ->> 'receiver_district'),'') else receiver_district end,
    receiver_landmark = case when p ? 'receiver_landmark' then nullif(trim(p ->> 'receiver_landmark'),'') else receiver_landmark end,
    receiver_police_station = case when p ? 'receiver_police_station' then nullif(trim(p ->> 'receiver_police_station'),'') else receiver_police_station end,
    box_count = coalesce(nullif(p ->> 'box_count','')::int, box_count),
    total_weight_kg = coalesce(nullif(p ->> 'total_weight_kg','')::numeric, total_weight_kg),
    special_instructions = case when p ? 'special_instructions' then nullif(trim(p ->> 'special_instructions'),'') else special_instructions end,
    admin_note = case when p ? 'admin_note' then nullif(trim(p ->> 'admin_note'),'') else admin_note end
  where id = p_id;
end $$;

create or replace function public.set_request_status(p_id uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.booking_requests;
begin
  perform public._require('requests.approve');
  if p_status not in ('contacted','rejected','spam','new') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  select * into r from public.booking_requests where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.status = 'converted' then raise exception 'request_converted' using errcode = 'P0001'; end if;
  update public.booking_requests
     set status = p_status::public.booking_request_status,
         rejected_reason = case when p_status in ('rejected','spam') then nullif(trim(coalesce(p_reason,'')),'') else null end
   where id = p_id;
end $$;

-- Approve & convert: creates customer (reused by phone), booking, boxes, items, receipt and optional first payment.
create or replace function public.convert_request_to_booking(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.booking_requests; v_hub uuid; v_agent uuid; v_cust uuid; v_bk public.bookings; v_calc jsonb;
  v_weight numeric; v_boxes int; v_rate numeric; v_ins numeric; v_pack numeric; v_add numeric; v_disc numeric; v_vat numeric;
  v_paid numeric; v_each numeric; v_left numeric; v_i int; v_box public.shipment_boxes; v_first text; v_rc public.receipts;
  v_pay jsonb; v_hubname text;
begin
  perform public._require('requests.approve');
  select * into r from public.booking_requests where id = (p ->> 'request_id')::uuid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.status = 'converted' then raise exception 'already_converted' using errcode = 'P0001'; end if;
  if r.status in ('rejected','spam') then raise exception 'request_closed' using errcode = 'P0001'; end if;

  v_weight := round(coalesce(nullif(p ->> 'total_weight_kg','')::numeric, r.total_weight_kg), 3);
  v_boxes := coalesce(nullif(p ->> 'box_count','')::int, r.box_count, 1);
  if v_weight is null or v_weight <= 0 then raise exception 'invalid_weight' using errcode = 'P0001'; end if;
  if v_boxes < 1 or v_boxes > 500 then raise exception 'invalid_boxes' using errcode = 'P0001'; end if;
  if r.destination_id is null then raise exception 'no_destination' using errcode = 'P0001'; end if;

  v_rate := coalesce(nullif(p ->> 'rate_per_kg','')::numeric, 0);
  v_ins := coalesce(nullif(p ->> 'insurance','')::numeric, 0);
  v_pack := coalesce(nullif(p ->> 'packing','')::numeric, 0);
  v_add := coalesce(nullif(p ->> 'additional_charges','')::numeric, 0);
  v_disc := coalesce(nullif(p ->> 'discount','')::numeric, 0);
  v_vat := coalesce(nullif(p ->> 'vat_percent','')::numeric, 0);
  v_paid := coalesce(nullif(p ->> 'amount_received','')::numeric, 0);
  if least(v_rate, v_ins, v_pack, v_add, v_disc, v_paid) < 0 then raise exception 'negative_amount' using errcode = 'P0001'; end if;
  v_calc := public.calc_receipt(v_weight, v_rate, v_ins, v_pack, v_add, v_disc, v_vat, v_paid);
  if v_paid > (v_calc ->> 'grand')::numeric + 0.0005 then raise exception 'overpayment' using errcode = 'P0001'; end if;

  v_hub := nullif(p ->> 'hub_id','')::uuid;
  if v_hub is null then
    select id into v_hub from public.hubs where destination_id = r.destination_id and is_active order by created_at limit 1;
  end if;
  if v_hub is null then raise exception 'no_hub' using errcode = 'P0001'; end if;
  select name into v_hubname from public.hubs where id = v_hub;

  v_agent := nullif(p ->> 'agent_id','')::uuid;
  if v_agent is not null and not exists (select 1 from public.agents a join public.profiles pr on pr.id = a.profile_id where a.profile_id = v_agent and pr.is_active) then
    raise exception 'invalid_agent' using errcode = 'P0001';
  end if;

  -- customer: reuse by sender phone, refresh blank fields only
  select id into v_cust from public.customers where phone = coalesce(r.sender_phone, r.phone) order by created_at limit 1;
  if v_cust is null then
    insert into public.customers (full_name, phone, whatsapp, email, address, cpr, created_by)
    values (coalesce(r.sender_name, r.customer_name), coalesce(r.sender_phone, r.phone), coalesce(r.sender_phone, r.phone),
            coalesce(r.sender_email, r.email), r.sender_address, r.sender_cpr, auth.uid())
    returning id into v_cust;
  else
    update public.customers set cpr = coalesce(cpr, r.sender_cpr), email = coalesce(email, r.sender_email, r.email),
           address = coalesce(address, r.sender_address) where id = v_cust;
  end if;

  insert into public.bookings (
    customer_id, hub_id, agent_id, destination_id, destination_city_id, status, payment_status,
    receiver_name, receiver_phone, receiver_address, receiver_city, receiver_village, receiver_district,
    receiver_landmark, receiver_police_station, subtotal, discount_amount, vat_amount, total,
    rate_per_kg, insurance, packing, additional_charges, vat_percent, amount_paid, box_count, total_weight_kg,
    box_size_id, shipping_mode_id, special_instructions, source_request_id, notes, created_by, estimated_delivery_date)
  values (
    v_cust, v_hub, v_agent, r.destination_id, r.destination_city_id, 'confirmed', 'unpaid',
    r.receiver_name, r.receiver_phone, r.receiver_address, coalesce(r.receiver_city, r.destination_city_text), r.receiver_village, r.receiver_district,
    r.receiver_landmark, r.receiver_police_station,
    (v_calc ->> 'subtotal')::numeric, v_disc, (v_calc ->> 'vat')::numeric, (v_calc ->> 'grand')::numeric,
    v_rate, v_ins, v_pack, v_add, v_vat, 0, v_boxes, v_weight,
    r.box_size_id, r.shipping_mode_id, r.special_instructions, r.id, nullif(trim(coalesce(p ->> 'notes','')),''), auth.uid(),
    nullif(p ->> 'estimated_delivery_date','')::date)
  returning * into v_bk;

  -- boxes: weight split evenly, remainder on the last box so the sum is exact
  v_each := round(v_weight / v_boxes, 3); v_left := v_weight;
  for v_i in 1..v_boxes loop
    insert into public.shipment_boxes (booking_id, box_number, weight_kg, status, current_hub_id)
    values (v_bk.id, v_i, case when v_i = v_boxes then v_left else v_each end, 'pending', v_hub)
    returning * into v_box;
    v_left := v_left - v_each;
    if v_i = 1 then v_first := v_box.tracking_number; end if;
    insert into public.tracking_events (shipment_box_id, event_type, description, location, hub_id, created_by)
    values (v_box.id, 'booking_confirmed', 'Booking confirmed', v_hubname, v_hub, auth.uid());
  end loop;
  update public.bookings set tracking_number = v_first where id = v_bk.id;

  insert into public.booking_items (booking_id, description, quantity, unit_price)
  select v_bk.id, name, quantity, 0 from public.booking_request_items where request_id = r.id and item_type in ('cargo','custom');

  insert into public.receipts (booking_id, total, vat_number, issued_by, kind)
  values (v_bk.id, (v_calc ->> 'grand')::numeric, public._vat_number(), auth.uid(), 'booking')
  returning * into v_rc;

  if v_paid > 0 then
    v_pay := public._insert_payment(v_bk.id, null, v_paid, coalesce(p ->> 'payment_method','cash'), null, 'Received at booking', 'payment', null);
  end if;

  update public.booking_requests set status = 'converted', converted_booking_id = v_bk.id where id = r.id;

  select * into v_bk from public.bookings where id = v_bk.id;
  return jsonb_build_object('booking_id', v_bk.id, 'sno', v_bk.booking_number, 'tracking_number', v_first,
    'receipt_id', v_rc.id, 'receipt_number', v_rc.receipt_number, 'booking_date', v_bk.created_at,
    'total', v_bk.total, 'amount_paid', v_bk.amount_paid, 'balance', v_bk.total - v_bk.amount_paid,
    'payment_status', v_bk.payment_status, 'calc', v_calc, 'payment', v_pay);
end $$;

-- ---------- Bookings -----------------------------------------------------------------------------------
create or replace function public.update_booking(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_calc jsonb; v_w numeric; v_rate numeric; v_ins numeric; v_pack numeric; v_add numeric; v_disc numeric; v_vat numeric;
begin
  perform public._require('bookings.manage');
  select * into b from public.bookings where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'booking_cancelled' using errcode = 'P0001'; end if;

  v_w := coalesce(nullif(p ->> 'total_weight_kg','')::numeric, b.total_weight_kg);
  v_rate := coalesce(nullif(p ->> 'rate_per_kg','')::numeric, b.rate_per_kg);
  v_ins := coalesce(nullif(p ->> 'insurance','')::numeric, b.insurance);
  v_pack := coalesce(nullif(p ->> 'packing','')::numeric, b.packing);
  v_add := coalesce(nullif(p ->> 'additional_charges','')::numeric, b.additional_charges);
  v_disc := coalesce(nullif(p ->> 'discount','')::numeric, b.discount_amount);
  v_vat := coalesce(nullif(p ->> 'vat_percent','')::numeric, b.vat_percent);
  if v_w <= 0 then raise exception 'invalid_weight' using errcode = 'P0001'; end if;
  v_calc := public.calc_receipt(v_w, v_rate, v_ins, v_pack, v_add, v_disc, v_vat, b.amount_paid);
  if (v_calc ->> 'grand')::numeric < b.amount_paid - 0.0005 then raise exception 'total_below_paid' using errcode = 'P0001'; end if;

  update public.bookings set
    receiver_name = coalesce(nullif(trim(p ->> 'receiver_name'),''), receiver_name),
    receiver_phone = coalesce(nullif(trim(p ->> 'receiver_phone'),''), receiver_phone),
    receiver_address = coalesce(nullif(trim(p ->> 'receiver_address'),''), receiver_address),
    receiver_city = coalesce(nullif(trim(p ->> 'receiver_city'),''), receiver_city),
    receiver_village = case when p ? 'receiver_village' then nullif(trim(p ->> 'receiver_village'),'') else receiver_village end,
    receiver_district = case when p ? 'receiver_district' then nullif(trim(p ->> 'receiver_district'),'') else receiver_district end,
    receiver_landmark = case when p ? 'receiver_landmark' then nullif(trim(p ->> 'receiver_landmark'),'') else receiver_landmark end,
    receiver_police_station = case when p ? 'receiver_police_station' then nullif(trim(p ->> 'receiver_police_station'),'') else receiver_police_station end,
    special_instructions = case when p ? 'special_instructions' then nullif(trim(p ->> 'special_instructions'),'') else special_instructions end,
    notes = case when p ? 'notes' then nullif(trim(p ->> 'notes'),'') else notes end,
    estimated_delivery_date = case when p ? 'estimated_delivery_date' then nullif(p ->> 'estimated_delivery_date','')::date else estimated_delivery_date end,
    total_weight_kg = v_w, rate_per_kg = v_rate, insurance = v_ins, packing = v_pack, additional_charges = v_add,
    discount_amount = v_disc, vat_percent = v_vat,
    subtotal = (v_calc ->> 'subtotal')::numeric, vat_amount = (v_calc ->> 'vat')::numeric, total = (v_calc ->> 'grand')::numeric
  where id = p_id;
  perform public.refresh_booking_payment(p_id);
  return v_calc;
end $$;

create or replace function public.assign_agent(p_booking uuid, p_agent uuid, p_hub uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._require('bookings.manage');
  if p_agent is not null and not exists (select 1 from public.agents a join public.profiles pr on pr.id = a.profile_id where a.profile_id = p_agent and pr.is_active) then
    raise exception 'invalid_agent' using errcode = 'P0001';
  end if;
  update public.bookings set agent_id = p_agent, hub_id = coalesce(p_hub, hub_id) where id = p_booking;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
end $$;

-- Public state -> box status / booking status
create or replace function public._state_box_status(p_state text)
returns public.shipment_status language sql immutable set search_path = '' as $$
  select case p_state when 'booking_confirmed' then 'pending' when 'processing' then 'received_at_hub' when 'packed' then 'packed'
    when 'dispatched' then 'manifested' when 'in_transit' then 'in_transit' when 'arrived_at_hub' then 'arrived'
    when 'customs_clearance' then 'customs' when 'out_for_delivery' then 'out_for_delivery' when 'delivered' then 'delivered'
    when 'cancelled' then 'cancelled' end::public.shipment_status
$$;
create or replace function public._state_booking_status(p_state text)
returns public.booking_status language sql immutable set search_path = '' as $$
  select case p_state when 'booking_confirmed' then 'confirmed' when 'processing' then 'collected' when 'packed' then 'received_at_hub'
    when 'dispatched' then 'received_at_hub' when 'in_transit' then 'in_transit' when 'arrived_at_hub' then 'arrived'
    when 'customs_clearance' then 'arrived' when 'out_for_delivery' then 'out_for_delivery' when 'delivered' then 'delivered'
    when 'on_hold' then 'on_hold' when 'cancelled' then 'cancelled' end::public.booking_status
$$;

create or replace function public.update_shipment_status(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_bid uuid := (p ->> 'booking_id')::uuid; v_state text := p ->> 'state'; v_note text := nullif(trim(coalesce(p ->> 'note','')),'');
  v_public boolean := coalesce((p ->> 'is_public')::boolean, true);
  v_ids uuid[]; b public.bookings; v_box public.shipment_boxes; v_hub text; v_n int := 0; v_target public.shipment_status;
  v_open int; v_other int; v_desc text;
begin
  perform public._require('shipments.update');
  if v_state not in ('booking_confirmed','processing','packed','dispatched','in_transit','arrived_at_hub','customs_clearance',
                     'out_for_delivery','delivered','on_hold','cancelled') then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  if v_state = 'cancelled' then raise exception 'use_cancel_booking' using errcode = 'P0001'; end if;
  select * into b from public.bookings where id = v_bid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'booking_cancelled' using errcode = 'P0001'; end if;

  if p ? 'box_ids' and jsonb_typeof(p -> 'box_ids') = 'array' and jsonb_array_length(p -> 'box_ids') > 0 then
    select array_agg(x::uuid) into v_ids from jsonb_array_elements_text(p -> 'box_ids') x;
  end if;
  select name into v_hub from public.hubs where id = coalesce(nullif(p ->> 'hub_id','')::uuid, b.hub_id);
  v_desc := coalesce(v_note, initcap(replace(v_state, '_', ' ')));

  for v_box in select * from public.shipment_boxes
               where booking_id = v_bid and status <> 'cancelled' and (v_ids is null or id = any(v_ids)) loop
    if v_state <> 'on_hold' then
      v_target := public._state_box_status(v_state);
      update public.shipment_boxes set status = v_target,
             current_hub_id = coalesce(nullif(p ->> 'hub_id','')::uuid, current_hub_id) where id = v_box.id;
    end if;
    insert into public.tracking_events (shipment_box_id, event_type, description, location, hub_id, is_public, created_by)
    values (v_box.id, v_state, v_desc, v_hub, coalesce(nullif(p ->> 'hub_id','')::uuid, b.hub_id), v_public, auth.uid());
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'no_boxes' using errcode = 'P0001'; end if;

  if v_state = 'on_hold' then
    update public.bookings set status = 'on_hold' where id = v_bid;
    insert into public.shipment_status_history (booking_id, from_status, to_status, note, hub_id, changed_by)
    values (v_bid, b.status::text, 'on_hold', v_note, b.hub_id, auth.uid());
  else
    -- booking-level state follows once every open box has reached the same state (or when resuming from hold)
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
  return jsonb_build_object('updated_boxes', v_n, 'state', v_state);
end $$;

create or replace function public.cancel_booking(p_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_box public.shipment_boxes;
begin
  perform public._require('bookings.manage');
  select * into b from public.bookings where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if b.status = 'delivered' then raise exception 'already_delivered' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then return; end if;
  for v_box in select * from public.shipment_boxes where booking_id = p_id and status <> 'cancelled' loop
    update public.shipment_boxes set status = 'cancelled' where id = v_box.id;
    insert into public.tracking_events (shipment_box_id, event_type, description, created_by)
    values (v_box.id, 'cancelled', coalesce(nullif(trim(coalesce(p_reason,'')),''), 'Booking cancelled'), auth.uid());
  end loop;
  update public.bookings set status = 'cancelled', cancelled_reason = nullif(trim(coalesce(p_reason,'')),'') where id = p_id;
end $$;

-- ---------- Dashboard (SECURITY INVOKER: RLS limits what each user can see) -----------------------------
create or replace function public.admin_dashboard(p_days int default 14)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bahrain')::date;
  v_month date := date_trunc('month', now() at time zone 'Asia/Bahrain')::date;
  k jsonb; v_days int := least(greatest(coalesce(p_days,14),1),90);
begin
  select jsonb_build_object(
    'today_bookings', count(*) filter (where (created_at at time zone 'Asia/Bahrain')::date = v_today),
    'total_bookings', count(*),
    'confirmed', count(*) filter (where status = 'confirmed'),
    'in_transit', count(*) filter (where status in ('in_transit','arrived','out_for_delivery')),
    'delivered', count(*) filter (where status = 'delivered'),
    'cancelled', count(*) filter (where status = 'cancelled'),
    'today_revenue', coalesce(sum(total) filter (where status <> 'cancelled' and (created_at at time zone 'Asia/Bahrain')::date = v_today), 0),
    'monthly_revenue', coalesce(sum(total) filter (where status <> 'cancelled' and (created_at at time zone 'Asia/Bahrain')::date >= v_month), 0),
    'total_revenue', coalesce(sum(total) filter (where status <> 'cancelled'), 0),
    'paid_amount', coalesce(sum(amount_paid) filter (where status <> 'cancelled'), 0),
    'unpaid_amount', coalesce(sum(total - amount_paid) filter (where status <> 'cancelled'), 0),
    'partial_payments', count(*) filter (where payment_status = 'partially_paid' and status <> 'cancelled'),
    'active_shipments', count(*) filter (where status not in ('delivered','cancelled','draft'))
  ) into k from public.bookings;

  k := k || jsonb_build_object(
    'pending_requests', (select count(*) from public.booking_requests where status in ('new','contacted')),
    'total_customers', (select count(*) from public.customers),
    'total_agents', (select count(*) from public.agents a join public.profiles pr on pr.id = a.profile_id where pr.is_active));

  return jsonb_build_object(
    'kpis', k,
    'daily_bookings', coalesce((select jsonb_agg(jsonb_build_object('date', d::date, 'count', coalesce(c.n, 0)) order by d)
        from generate_series(v_today - (v_days - 1), v_today, interval '1 day') d
        left join (select (created_at at time zone 'Asia/Bahrain')::date dd, count(*) n from public.bookings group by 1) c on c.dd = d::date), '[]'),
    'monthly_revenue', coalesce((select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'revenue', coalesce(c.s, 0)) order by m)
        from generate_series(date_trunc('month', v_today::timestamp) - interval '11 months', date_trunc('month', v_today::timestamp), interval '1 month') m
        left join (select date_trunc('month', created_at at time zone 'Asia/Bahrain') mm, sum(total) s from public.bookings where status <> 'cancelled' group by 1) c on c.mm = m), '[]'),
    'by_destination', coalesce((select jsonb_agg(jsonb_build_object('name', name_en, 'count', n, 'revenue', s) order by n desc)
        from (select d.name_en, count(*) n, coalesce(sum(b.total) filter (where b.status <> 'cancelled'), 0) s
              from public.bookings b join public.destinations d on d.id = b.destination_id group by d.name_en) x), '[]'),
    'agent_performance', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'bookings', n, 'revenue', s) order by n desc)
        from (select coalesce(pr.full_name, pr.username::text, 'Agent') name, count(*) n, coalesce(sum(b.total) filter (where b.status <> 'cancelled'), 0) s
              from public.bookings b join public.profiles pr on pr.id = b.agent_id group by 1 order by 2 desc limit 10) x), '[]'),
    'payment_collection', coalesce((select jsonb_agg(jsonb_build_object('date', d::date, 'amount', coalesce(c.s, 0)) order by d)
        from generate_series(v_today - (v_days - 1), v_today, interval '1 day') d
        left join (select (paid_at at time zone 'Asia/Bahrain')::date dd,
                          sum(case when kind = 'refund' then -amount else amount end) s from public.payments group by 1) c on c.dd = d::date), '[]'),
    'recent_bookings', coalesce((select jsonb_agg(x) from (select b.id, b.booking_number, b.created_at, b.total, b.amount_paid, b.status, b.payment_status, c.full_name as sender
        from public.bookings b join public.customers c on c.id = b.customer_id order by b.created_at desc limit 8) x), '[]'),
    'recent_payments', coalesce((select jsonb_agg(x) from (select p.id, p.payment_number, p.paid_at, p.amount, p.kind, p.method, bk.booking_number
        from public.payments p left join public.bookings bk on bk.id = p.booking_id order by p.paid_at desc nulls last limit 8) x), '[]'),
    'pending_approvals', coalesce((select jsonb_agg(x) from (select id, request_number, created_at, coalesce(sender_name, customer_name) as sender, box_count, total_weight_kg
        from public.booking_requests where status in ('new','contacted') order by created_at desc limit 8) x), '[]'),
    'notifications', coalesce((select jsonb_agg(x) from (select id, type, title, body, is_read, created_at
        from public.notifications where user_id = auth.uid() order by created_at desc limit 8) x), '[]')
  );
end $$;

-- ---------- Report views (RLS of the querying user applies) --------------------------------------------------
create or replace view public.v_report_bookings with (security_invoker = true) as
select b.id, b.booking_number as sno, b.tracking_number, b.created_at, (b.created_at at time zone 'Asia/Bahrain')::date as booking_date,
       c.full_name as sender, c.phone as sender_phone, c.cpr, b.receiver_name as receiver,
       d.code as country_code, d.name_en as country, ci.name_en as city, h.name as hub, h.id as hub_id,
       b.agent_id, ap.full_name as agent, sm.name_en as shipping_mode,
       b.box_count as boxes, b.total_weight_kg as weight_kg, b.subtotal, b.discount_amount as discount, b.vat_amount as vat,
       b.total, b.amount_paid as paid, (b.total - b.amount_paid) as balance, b.payment_status::text as payment_status,
       b.status::text as status, b.customer_id, b.destination_id
from public.bookings b
join public.customers c on c.id = b.customer_id
join public.destinations d on d.id = b.destination_id
join public.hubs h on h.id = b.hub_id
left join public.cities ci on ci.id = b.destination_city_id
left join public.profiles ap on ap.id = b.agent_id
left join public.shipping_modes sm on sm.id = b.shipping_mode_id;

create or replace view public.v_report_payments with (security_invoker = true) as
select p.id, p.payment_number, p.paid_at, (p.paid_at at time zone 'Asia/Bahrain')::date as pay_date, p.kind, p.method::text as method,
       p.amount, case when p.kind = 'refund' then -p.amount else p.amount end as signed_amount, p.reference,
       b.booking_number as sno, c.full_name as customer, d.code as country_code, d.name_en as country, rp.full_name as received_by
from public.payments p
left join public.bookings b on b.id = p.booking_id
left join public.customers c on c.id = p.customer_id
left join public.destinations d on d.id = b.destination_id
left join public.profiles rp on rp.id = p.received_by;

create or replace view public.v_report_order_items with (security_invoker = true) as
select oi.id, o.order_number, o.created_at, (o.created_at at time zone 'Asia/Bahrain')::date as order_date, o.status::text as order_status,
       oi.product_name, oi.sku, oi.quantity, oi.unit_price, oi.line_total, oi.unit_cost,
       coalesce(oi.unit_cost, 0) * oi.quantity as cost_total, oi.line_total - coalesce(oi.unit_cost, 0) * oi.quantity as margin,
       c.full_name as customer
from public.order_items oi join public.orders o on o.id = oi.order_id join public.customers c on c.id = o.customer_id;

grant select on public.v_report_bookings, public.v_report_payments, public.v_report_order_items to authenticated, service_role;

-- ---------- Execution rights ------------------------------------------------------------------------------------
revoke all on function
  public.record_payment(jsonb), public.record_refund(jsonb), public.link_proof_to_booking(uuid, uuid),
  public.verify_payment_proof(jsonb), public.reject_payment_proof(uuid, text), public.update_request(uuid, jsonb),
  public.set_request_status(uuid, text, text), public.convert_request_to_booking(jsonb), public.update_booking(uuid, jsonb),
  public.assign_agent(uuid, uuid, uuid), public.update_shipment_status(jsonb), public.cancel_booking(uuid, text),
  public.admin_dashboard(int)
from public, anon;
grant execute on function
  public.record_payment(jsonb), public.record_refund(jsonb), public.link_proof_to_booking(uuid, uuid),
  public.verify_payment_proof(jsonb), public.reject_payment_proof(uuid, text), public.update_request(uuid, jsonb),
  public.set_request_status(uuid, text, text), public.convert_request_to_booking(jsonb), public.update_booking(uuid, jsonb),
  public.assign_agent(uuid, uuid, uuid), public.update_shipment_status(jsonb), public.cancel_booking(uuid, text),
  public.admin_dashboard(int)
to authenticated;
