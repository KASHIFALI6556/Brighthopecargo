-- Phase 5: realtime publication + complete notification coverage (additive only; no data is touched)

-- ---------- 1. Realtime publication (RLS still decides which rows each subscriber receives) ----------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['booking_requests','bookings','payments','payment_proof_submissions','orders','products',
                             'delivery_proofs','agent_collections','agent_messages','manifests','agent_notes'] loop
      if to_regclass('public.' || t) is not null
         and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ---------- 2. Duplicate-proof notifications ----------
alter table public.notifications add column if not exists dedupe_key text;
create unique index if not exists notifications_dedupe_uq on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

create or replace function public.notify_user(p_user uuid, p_type text, p_title text, p_body text, p_data jsonb, p_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, type, title, body, data, dedupe_key)
  values (p_user, p_type, p_title, p_body, coalesce(p_data, '{}'::jsonb), p_key)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end $$;
revoke all on function public.notify_user(uuid, text, text, text, jsonb, text) from public, anon, authenticated;

-- office fan-out with a dedupe key
create or replace function public.notify_staff_k(p_type text, p_title text, p_body text, p_data jsonb, p_permission text, p_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, title, body, data, dedupe_key)
  select pr.id, p_type, p_title, p_body, coalesce(p_data, '{}'::jsonb), p_key
  from public.profiles pr join public.roles r on r.id = pr.role_id
  where pr.is_active and r.code in ('super_admin','manager','staff')
    and public.profile_has_permission(pr.id, p_permission)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end $$;
revoke all on function public.notify_staff_k(text, text, text, jsonb, text, text) from public, anon, authenticated;

-- customer account (if the customer has one) for a booking
create or replace function public._booking_customer_profile(p_booking uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.profile_id from public.bookings b join public.customers c on c.id = b.customer_id where b.id = p_booking
$$;
revoke all on function public._booking_customer_profile(uuid) from public, anon, authenticated;

-- ---------- 3. Admin: new request / pending approval ----------
create or replace function public.trg_notify_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.agent_id is not null then
    perform public.notify_staff_k('pending_approval', 'PENDING APPROVAL: FIELD BOOKING FROM ' || upper(coalesce(new.sender_name, new.customer_name)),
      new.request_number, jsonb_build_object('request_id', new.id, 'reference', new.request_number), 'requests.approve', 'req:' || new.id);
  else
    perform public.notify_staff_k('new_request', 'NEW BOOKING FROM ' || upper(coalesce(new.sender_name, new.customer_name)),
      new.request_number, jsonb_build_object('request_id', new.id, 'reference', new.request_number), 'requests.view', 'req:' || new.id);
  end if;
  -- "booking received" for customers that have an online account (matched on phone)
  perform public.notify_user(c.profile_id, 'booking_received', 'Booking received', new.request_number,
    jsonb_build_object('request_id', new.id), 'recv:' || new.id)
  from public.customers c where c.profile_id is not null and c.phone is not null and c.phone = new.phone;
  return new;
end $$;

-- ---------- 4. Booking lifecycle: customer + assigned agent + admin ----------
create or replace function public.trg_notify_booking_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cust uuid; v_title text; v_type text; v_actor_agent boolean;
begin
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status then return new; end if;
  end if;
  v_cust := public._booking_customer_profile(new.id);
  select case new.status
    when 'confirmed' then 'Booking confirmed'
    when 'in_transit' then 'Shipment dispatched'
    when 'arrived' then 'Shipment arrived'
    when 'out_for_delivery' then 'Out for delivery'
    when 'delivered' then 'Delivered' end into v_title;
  select case new.status when 'confirmed' then 'booking_confirmed' when 'in_transit' then 'shipment_dispatched'
    when 'arrived' then 'shipment_arrived' when 'out_for_delivery' then 'out_for_delivery' when 'delivered' then 'delivered' end into v_type;
  if v_title is not null then
    perform public.notify_user(v_cust, v_type, v_title, new.booking_number,
      jsonb_build_object('booking_id', new.id, 'tracking', new.tracking_number), 'bk:' || new.id || ':' || new.status);
  end if;

  if tg_op = 'INSERT' then return new; end if;     -- assignment trigger covers agents on insert
  v_actor_agent := auth.uid() is not null and public.is_agent();
  if v_actor_agent then
    -- admin sees agent activity immediately
    perform public.notify_staff_k('agent_activity', 'Agent update: ' || new.booking_number, new.status::text,
      jsonb_build_object('booking_id', new.id, 'status', new.status::text), 'shipments.view', 'act:' || new.id || ':' || new.status);
  elsif new.agent_id is not null then
    -- agent sees office changes to their shipments
    perform public.notify_user(new.agent_id, 'booking_update', 'Booking updated: ' || new.booking_number,
      new.status::text, jsonb_build_object('booking_id', new.id, 'status', new.status::text), 'upd:' || new.id || ':' || new.status);
    if new.status = 'out_for_delivery' then
      perform public.notify_user(new.agent_id, 'delivery_task', 'New delivery task: ' || new.booking_number, null,
        jsonb_build_object('booking_id', new.id), 'task:' || new.id);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notify_booking_status on public.bookings;
create trigger notify_booking_status after insert or update of status on public.bookings
  for each row execute function public.trg_notify_booking_status();

-- assignment / reassignment
create or replace function public.trg_notify_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.agent_id is not null and new.agent_id is distinct from auth.uid() then
      perform public.notify_user(new.agent_id, 'assignment', 'New shipment assigned: ' || new.booking_number, null,
        jsonb_build_object('booking_id', new.id), 'asg:' || new.id || ':' || new.agent_id);
    end if;
  elsif new.agent_id is distinct from old.agent_id then
    if old.agent_id is not null then
      perform public.notify_user(old.agent_id, 'reassigned', 'Shipment reassigned: ' || new.booking_number, null,
        jsonb_build_object('booking_id', new.id), 'rea:' || new.id || ':' || old.agent_id || ':' || coalesce(new.agent_id::text, '-'));
    end if;
    if new.agent_id is not null then
      perform public.notify_user(new.agent_id, 'assignment', 'New shipment assigned: ' || new.booking_number, null,
        jsonb_build_object('booking_id', new.id), 'asg:' || new.id || ':' || new.agent_id);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notify_assignment on public.bookings;
create trigger notify_assignment after insert or update of agent_id on public.bookings
  for each row execute function public.trg_notify_assignment();

-- ---------- 5. Payment proof outcome -> customer account ----------
create or replace function public.trg_notify_proof_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status in ('approved','rejected') and new.booking_id is not null then
    perform public.notify_user(public._booking_customer_profile(new.booking_id),
      case when new.status = 'approved' then 'payment_verified' else 'payment_rejected' end,
      case when new.status = 'approved' then 'Payment verified' else 'Payment proof rejected' end,
      new.submission_number, jsonb_build_object('submission_id', new.id), 'prf:' || new.id || ':' || new.status);
  end if;
  return new;
end $$;
drop trigger if exists notify_proof_review on public.payment_proof_submissions;
create trigger notify_proof_review after update of status on public.payment_proof_submissions
  for each row execute function public.trg_notify_proof_review();

-- ---------- 6. Indexes for realtime-driven list queries ----------
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists booking_requests_agent_idx on public.booking_requests (agent_id) where agent_id is not null;
create index if not exists payment_proofs_status_idx on public.payment_proof_submissions (status, created_at desc);

-- ---------- 7. Security hardening found in the Phase 5 audit ----------
-- PostgreSQL grants EXECUTE to PUBLIC by default, so anonymous visitors could call these through /rest/v1/rpc:
-- the code generators (burning sequence numbers) and the payment-recalculation helpers.
-- Nothing public needs them: public inserts go through the server (service role) and SECURITY DEFINER functions.
revoke execute on function public.gen_code(text, text, int) from public, anon;
revoke execute on function public.gen_tracking_number() from public, anon;
revoke execute on function public.gen_request_ref() from public, anon;
revoke execute on function public._vat_number() from public, anon;
grant execute on function public.gen_code(text, text, int), public.gen_tracking_number(), public.gen_request_ref(), public._vat_number() to authenticated, service_role;
revoke execute on function public.refresh_booking_payment(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_order_payment(uuid) from public, anon, authenticated;
grant execute on function public.refresh_booking_payment(uuid), public.refresh_order_payment(uuid) to service_role;

-- Public bucket must not host SVG: an SVG can carry script and is served from the storage origin. (No existing rows are touched.)
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp'] where id = 'site-assets';

-- ---------- 8. Performance: indexes on foreign keys used by RLS, joins and list screens (additive, IF NOT EXISTS) ----------
create index if not exists agent_collections_booking_idx on public.agent_collections (booking_id);
create index if not exists agent_collections_hub_idx on public.agent_collections (hub_id);
create index if not exists agent_messages_booking_idx on public.agent_messages (booking_id) where booking_id is not null;
create index if not exists delivery_proofs_agent_idx on public.delivery_proofs (agent_id);
create index if not exists delivery_proofs_hub_idx on public.delivery_proofs (hub_id);
create index if not exists payment_proofs_booking_idx on public.payment_proof_submissions (booking_id) where booking_id is not null;
create index if not exists manifests_agent_idx on public.manifests (agent_id) where agent_id is not null;
create index if not exists orders_booking_idx on public.orders (booking_id) where booking_id is not null;
create index if not exists tracking_events_hub_idx on public.tracking_events (hub_id) where hub_id is not null;
create index if not exists status_history_booking_idx on public.shipment_status_history (booking_id, created_at desc);
create index if not exists status_history_hub_idx on public.shipment_status_history (hub_id) where hub_id is not null;
create index if not exists booking_requests_hub_idx on public.booking_requests (hub_id) where hub_id is not null;
create index if not exists booking_requests_converted_idx on public.booking_requests (converted_booking_id) where converted_booking_id is not null;
create index if not exists booking_requests_destination_idx on public.booking_requests (destination_id);
create index if not exists bookings_city_idx on public.bookings (destination_city_id);
create index if not exists order_items_product_idx on public.order_items (product_id);
create index if not exists cart_items_product_idx on public.cart_items (product_id);
create index if not exists receipts_order_idx on public.receipts (order_id) where order_id is not null;
create index if not exists payments_received_by_idx on public.payments (received_by) where received_by is not null;
create index if not exists customers_name_lower_idx on public.customers (lower(full_name));

-- ---------- 9. Hotfix: agent dashboard timed out with many tracking events (nested RLS per row) ----------
-- bookings this caller may see: office = all, agent = own hubs only (same rule as the RLS policy)
create or replace function public._dash_visible()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select b.id from public.bookings b
  where b.status <> 'cancelled' and (public.is_staff() or (public.is_agent() and b.hub_id in (select public.my_hub_ids())))
$$;
revoke all on function public._dash_visible() from public, anon, authenticated;

create or replace function public.agent_dashboard(p_days int default 14)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bahrain')::date;
  n int := least(greatest(coalesce(p_days, 14), 7), 60);
  v_me uuid := auth.uid();
  k jsonb; d jsonb;
begin
  if not (public.is_agent() or public.is_staff()) then raise exception 'forbidden' using errcode = '42501'; end if;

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
  into k from public.bookings b join (select public._dash_visible() as id) x on x.id = b.id;

  k := k || jsonb_build_object(
    'today_payments', coalesce((select sum(c.amount) from public.agent_collections c
        where c.status <> 'rejected' and (public.is_staff() or c.agent_id = v_me)
          and (c.collected_at at time zone 'Asia/Bahrain')::date = v_today), 0),
    'my_pending_collections', (select count(*) from public.agent_collections c where c.status = 'pending' and c.agent_id = v_me),
    'my_requests_pending', (select count(*) from public.booking_requests r where r.agent_id = v_me and r.status = 'new'),
    'unread_messages', (select count(*) from public.agent_messages m where m.agent_id = v_me and m.from_office and m.read_at is null));

  select jsonb_agg(jsonb_build_object('day', g.day,
      'bookings', coalesce(bk.c, 0), 'delivered', coalesce(dl.c, 0), 'updates', coalesce(up.c, 0), 'collected', coalesce(co.s, 0)) order by g.day)
  into d
  from (select (v_today - s)::date as day from generate_series(n - 1, 0, -1) s) g
  left join (select (b.created_at at time zone 'Asia/Bahrain')::date as day, count(*) c from public.bookings b join (select public._dash_visible() as id) x on x.id = b.id group by 1) bk on bk.day = g.day
  left join (select (b.delivered_at at time zone 'Asia/Bahrain')::date as day, count(*) c from public.bookings b join (select public._dash_visible() as id) x on x.id = b.id where b.status = 'delivered' group by 1) dl on dl.day = g.day
  left join (select (t.occurred_at at time zone 'Asia/Bahrain')::date as day, count(*) c
             from public.tracking_events t join public.shipment_boxes sb on sb.id = t.shipment_box_id join (select public._dash_visible() as id) x on x.id = sb.booking_id
             where t.occurred_at >= (v_today - n)::timestamp group by 1) up on up.day = g.day
  left join (select (c.collected_at at time zone 'Asia/Bahrain')::date as day, sum(c.amount) s from public.agent_collections c
             where c.status <> 'rejected' and (public.is_staff() or c.agent_id = v_me) group by 1) co on co.day = g.day;

  return k || jsonb_build_object('daily', coalesce(d, '[]'::jsonb));
end $$;

revoke all on function public.agent_dashboard(int) from public, anon;
grant execute on function public.agent_dashboard(int) to authenticated;
