-- The shop price is decided by the database, never by the browser: product lines in a booking request are
-- always priced at the product's current effective price (sale price when it is lower than the list price).
create or replace function public.trg_request_item_price()
returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.products;
begin
  if new.item_type = 'product' and new.ref_id is not null then
    select * into p from public.products where id = new.ref_id;
    if found then
      new.unit_price := case when p.sale_price is not null and p.sale_price < p.price then p.sale_price else p.price end;
      new.name := coalesce(new.name, p.name_en);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists request_item_price on public.booking_request_items;
create trigger request_item_price before insert on public.booking_request_items for each row execute function public.trg_request_item_price();
