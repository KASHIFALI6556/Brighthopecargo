-- =====================================================================
-- PHASE 3 — shop orders (kept separate from cargo bookings) and default hubs
-- =====================================================================
insert into public.hubs (code, name, destination_id, is_origin)
select v.code, v.name, d.id, false
from (values ('PK-HUB','Pakistan Hub','PK'), ('IN-HUB','India Hub','IN'), ('BD-HUB','Bangladesh Hub','BD')) v(code, name, dc)
join public.destinations d on d.code = v.dc
on conflict (code) do nothing;

create or replace function public.create_order(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_cust uuid := (p ->> 'customer_id')::uuid; it jsonb; pr public.products; v_qty int; v_price numeric;
  v_sub numeric := 0; v_order public.orders; v_ship numeric := coalesce(nullif(p ->> 'shipping_amount','')::numeric, 0);
  v_vat_pct numeric := coalesce(nullif(p ->> 'vat_percent','')::numeric, 0); v_vat numeric; v_n int := 0;
begin
  perform public._require('orders.manage');
  if not exists (select 1 from public.customers where id = v_cust) then raise exception 'invalid_customer' using errcode = 'P0001'; end if;
  if jsonb_typeof(p -> 'items') is distinct from 'array' or jsonb_array_length(p -> 'items') = 0 then
    raise exception 'no_items' using errcode = 'P0001';
  end if;
  if v_ship < 0 or v_vat_pct < 0 then raise exception 'negative_amount' using errcode = 'P0001'; end if;

  insert into public.orders (customer_id, shipping_amount, shipping_name, shipping_phone, shipping_address, notes)
  values (v_cust, v_ship, nullif(p ->> 'shipping_name',''), nullif(p ->> 'shipping_phone',''), nullif(p ->> 'shipping_address',''),
          nullif(trim(coalesce(p ->> 'notes','')),''))
  returning * into v_order;

  for it in select * from jsonb_array_elements(p -> 'items') loop
    v_qty := (it ->> 'quantity')::int;
    if v_qty is null or v_qty < 1 then raise exception 'invalid_quantity' using errcode = 'P0001'; end if;
    select * into pr from public.products where id = (it ->> 'product_id')::uuid for update;
    if not found or not pr.is_active then raise exception 'invalid_product' using errcode = 'P0001'; end if;
    if pr.stock_quantity < v_qty then raise exception 'insufficient_stock: %', pr.name_en using errcode = 'P0001'; end if;
    v_price := coalesce(nullif(it ->> 'unit_price','')::numeric, pr.sale_price, pr.price);
    if v_price is null then raise exception 'no_price: %', pr.name_en using errcode = 'P0001'; end if;
    insert into public.order_items (order_id, product_id, product_name, sku, quantity, unit_price, unit_cost)
    values (v_order.id, pr.id, pr.name_en, pr.sku, v_qty, v_price, pr.purchase_price);
    update public.products set stock_quantity = stock_quantity - v_qty where id = pr.id;
    v_sub := v_sub + v_qty * v_price; v_n := v_n + 1;
  end loop;

  v_vat := round(v_sub * v_vat_pct / 100, 3);
  update public.orders set subtotal = v_sub, vat_amount = v_vat, total = v_sub + v_vat + v_ship where id = v_order.id
  returning * into v_order;
  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'total', v_order.total, 'items', v_n);
end $$;

create or replace function public.set_order_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; v_ok boolean;
begin
  perform public._require('orders.manage');
  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  v_ok := (o.status = 'pending' and p_status in ('confirmed','cancelled'))
       or (o.status = 'confirmed' and p_status in ('processing','cancelled'))
       or (o.status = 'processing' and p_status in ('shipped','cancelled'))
       or (o.status = 'shipped' and p_status = 'delivered');
  if not v_ok then raise exception 'invalid_transition: % -> %', o.status, p_status using errcode = 'P0001'; end if;
  if p_status = 'cancelled' then
    update public.products p set stock_quantity = p.stock_quantity + oi.quantity
      from public.order_items oi where oi.order_id = p_id and oi.product_id = p.id;
  end if;
  update public.orders set status = p_status::public.order_status where id = p_id;
end $$;

revoke all on function public.create_order(jsonb), public.set_order_status(uuid, text) from public, anon;
grant execute on function public.create_order(jsonb), public.set_order_status(uuid, text) to authenticated;
