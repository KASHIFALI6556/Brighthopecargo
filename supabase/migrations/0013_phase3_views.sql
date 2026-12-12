-- =====================================================================
-- PHASE 3 — list view used by the All Bookings table (security_invoker: RLS of the querying user applies)
-- =====================================================================
create or replace view public.v_booking_list with (security_invoker = true) as
select b.id, b.booking_number as sno, b.tracking_number, rq.request_number as reference, b.created_at,
       (b.created_at at time zone 'Asia/Bahrain')::date as booking_date,
       c.full_name as sender, c.phone as sender_phone, c.cpr, b.receiver_name as receiver, b.receiver_phone,
       d.code as country_code, d.name_en as country, ci.name_en as city, coalesce(ci.name_en, b.receiver_city) as city_text, b.destination_city_id,
       b.box_count as boxes, b.total_weight_kg as weight_kg, b.total, b.amount_paid as paid, (b.total - b.amount_paid) as balance,
       b.payment_status::text as payment_status, b.status::text as status,
       (select sb.status::text from public.shipment_boxes sb where sb.booking_id = b.id order by sb.box_number limit 1) as shipment_status,
       b.agent_id, ap.full_name as agent, h.name as hub, b.hub_id, b.customer_id, b.destination_id
from public.bookings b
join public.customers c on c.id = b.customer_id
join public.destinations d on d.id = b.destination_id
join public.hubs h on h.id = b.hub_id
left join public.cities ci on ci.id = b.destination_city_id
left join public.profiles ap on ap.id = b.agent_id
left join public.booking_requests rq on rq.id = b.source_request_id;
grant select on public.v_booking_list to authenticated, service_role;

create or replace view public.v_customer_summary with (security_invoker = true) as
select c.id, c.customer_code, c.full_name, c.phone, c.cpr, c.address, c.email, c.created_at,
       coalesce(s.bookings, 0) as total_bookings, coalesce(s.weight, 0) as total_weight_kg,
       coalesce(s.paid, 0) as total_payments, coalesce(s.outstanding, 0) as outstanding
from public.customers c
left join (select customer_id, count(*) as bookings, sum(total_weight_kg) as weight, sum(amount_paid) as paid, sum(total - amount_paid) as outstanding
           from public.bookings where status <> 'cancelled' group by customer_id) s on s.customer_id = c.id;
grant select on public.v_customer_summary to authenticated, service_role;
