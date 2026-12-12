-- HOTFIX: agent_dashboard was timing out (nested row-level security evaluated per tracking event, 14 times).
-- Same results, same hub scoping, computed in one pass. Safe to run more than once. No data is changed.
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
notify pgrst, 'reload schema';
