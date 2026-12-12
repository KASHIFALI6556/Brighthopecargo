-- =====================================================================
-- PHASE 3 — finance dashboard and profit / loss (cargo and product revenue kept apart)
-- =====================================================================
create or replace function public.finance_summary()
returns jsonb language plpgsql stable set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Bahrain')::date; v_month date := date_trunc('month', now() at time zone 'Asia/Bahrain')::date; r jsonb;
begin
  if not (public.has_permission('payments.view') or public.has_permission('payments.record')) then
    raise exception 'forbidden: payments.view required' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'cash_received',    coalesce(sum(case when kind='refund' then -amount else amount end) filter (where method = 'cash'), 0),
    'bank_transfers',   coalesce(sum(case when kind='refund' then -amount else amount end) filter (where method = 'bank_transfer'), 0),
    'online',           coalesce(sum(case when kind='refund' then -amount else amount end) filter (where method in ('online','card')), 0),
    'other',            coalesce(sum(case when kind='refund' then -amount else amount end) filter (where method in ('other','cheque')), 0),
    'total_collection', coalesce(sum(case when kind='refund' then -amount else amount end), 0),
    'cargo_collection', coalesce(sum(case when kind='refund' then -amount else amount end) filter (where booking_id is not null), 0),
    'product_collection', coalesce(sum(case when kind='refund' then -amount else amount end) filter (where order_id is not null), 0),
    'refunds',          coalesce(sum(amount) filter (where kind='refund'), 0),
    'daily_collection', coalesce(sum(case when kind='refund' then -amount else amount end) filter (where (paid_at at time zone 'Asia/Bahrain')::date = v_today), 0),
    'monthly_collection', coalesce(sum(case when kind='refund' then -amount else amount end) filter (where (paid_at at time zone 'Asia/Bahrain')::date >= v_month), 0)
  ) into r from public.payments;
  return r || jsonb_build_object(
    'outstanding_cargo', (select coalesce(sum(total - amount_paid), 0) from public.bookings where status <> 'cancelled'),
    'outstanding_orders', (select coalesce(sum(total - amount_paid), 0) from public.orders where status not in ('cancelled','refunded')));
end $$;

create or replace function public.profit_loss(p_from date, p_to date)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  c_rev numeric; c_coll numeric; o_rev numeric; o_cogs numeric; o_coll numeric; e_tot numeric; e_cat jsonb; v_est numeric;
begin
  perform public._require('expenses.view');
  select coalesce(sum(total),0) into c_rev from public.bookings
    where status <> 'cancelled' and (created_at at time zone 'Asia/Bahrain')::date between p_from and p_to;
  select coalesce(sum(case when kind='refund' then -amount else amount end),0) into c_coll from public.payments
    where booking_id is not null and (paid_at at time zone 'Asia/Bahrain')::date between p_from and p_to;
  select coalesce(sum(total),0) into o_rev from public.orders
    where status not in ('cancelled','refunded') and (created_at at time zone 'Asia/Bahrain')::date between p_from and p_to;
  select coalesce(sum(coalesce(oi.unit_cost,0) * oi.quantity),0) into o_cogs from public.order_items oi join public.orders o on o.id = oi.order_id
    where o.status not in ('cancelled','refunded') and (o.created_at at time zone 'Asia/Bahrain')::date between p_from and p_to;
  select coalesce(sum(case when kind='refund' then -amount else amount end),0) into o_coll from public.payments
    where order_id is not null and (paid_at at time zone 'Asia/Bahrain')::date between p_from and p_to;
  select coalesce(sum(amount),0) into e_tot from public.expenses where expense_date between p_from and p_to;
  select coalesce(jsonb_agg(jsonb_build_object('category', name_en, 'amount', s) order by s desc), '[]') into e_cat
    from (select c.name_en, sum(e.amount) s from public.expenses e join public.expense_categories c on c.id = e.category_id
          where e.expense_date between p_from and p_to group by c.name_en) x;
  v_est := c_rev + (o_rev - o_cogs) - e_tot;
  return jsonb_build_object('from', p_from, 'to', p_to,
    'cargo_revenue', c_rev, 'cargo_collected', c_coll,
    'product_revenue', o_rev, 'product_cost', o_cogs, 'product_margin', o_rev - o_cogs, 'product_collected', o_coll,
    'expenses', e_tot, 'expenses_by_category', e_cat,
    'estimated_profit', v_est,
    'collected_profit', c_coll + o_coll - o_cogs - e_tot);
end $$;

revoke all on function public.finance_summary(), public.profit_loss(date, date) from public, anon;
grant execute on function public.finance_summary(), public.profit_loss(date, date) to authenticated;
