-- =====================================================================
-- Row Level Security. Default = deny; every table is locked, then opened deliberately.
-- Roles: super_admin | manager | staff (admin portal), agent (hub-scoped), customer (own data), anon (public).
-- Service-role keys bypass RLS and are used ONLY in server code.
-- =====================================================================
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Explicit grants (Supabase applies these by default; stated here so the migration is self-contained).
-- RLS below is what actually restricts rows; anon grants are tightened at the end of this file.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ---------- Roles / permissions ------------------------------------------
create policy roles_read on public.roles for select to authenticated using (true);
create policy roles_admin on public.roles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy permissions_read on public.permissions for select to authenticated using (true);
create policy permissions_admin on public.permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);
create policy role_permissions_admin on public.role_permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Reference data (public read of active rows) -------------------
create policy destinations_read on public.destinations for select to anon, authenticated using (is_active or public.is_staff());
create policy destinations_write on public.destinations for all to authenticated using (public.is_manager_or_above()) with check (public.is_manager_or_above());
create policy cities_read on public.cities for select to anon, authenticated using (is_active or public.is_staff());
create policy cities_write on public.cities for all to authenticated using (public.is_manager_or_above()) with check (public.is_manager_or_above());
create policy services_read on public.services for select to anon, authenticated using (is_active or public.is_staff());
create policy services_write on public.services for all to authenticated using (public.is_manager_or_above()) with check (public.is_manager_or_above());

-- ---------- Hubs ---------------------------------------------------------
create policy hubs_read on public.hubs for select to authenticated
  using (public.is_staff() or id in (select public.my_hub_ids()));
create policy hubs_admin on public.hubs for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Profiles / staff / agents -------------------------------------
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_staff());
create policy profiles_update_self on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy staff_read on public.staff for select to authenticated using (profile_id = auth.uid() or public.is_staff());
create policy staff_admin on public.staff for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy agents_read on public.agents for select to authenticated using (profile_id = auth.uid() or public.is_staff());
create policy agents_admin on public.agents for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy agent_hubs_read on public.agent_hubs for select to authenticated using (agent_id = auth.uid() or public.is_staff());
create policy agent_hubs_admin on public.agent_hubs for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Customers -----------------------------------------------------
create policy customers_read on public.customers for select to authenticated using (
  public.is_staff()
  or profile_id = auth.uid()
  or (public.is_agent() and exists (
        select 1 from public.bookings b
        where b.customer_id = customers.id and b.hub_id in (select public.my_hub_ids())))
  or (public.is_agent() and created_by = auth.uid())
);
create policy customers_staff_write on public.customers for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy customers_agent_insert on public.customers for insert to authenticated
  with check (public.is_agent() and created_by = auth.uid());
create policy customers_agent_update on public.customers for update to authenticated
  using (public.is_agent() and created_by = auth.uid()) with check (public.is_agent() and created_by = auth.uid());

-- ---------- Booking requests (public submissions go through a server API route) ----
create policy booking_requests_staff on public.booking_requests for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- ---------- Bookings ------------------------------------------------------
create policy bookings_read on public.bookings for select to authenticated using (
  public.is_staff()
  or customer_id = public.my_customer_id()
  or (public.is_agent() and hub_id in (select public.my_hub_ids()))
);
create policy bookings_staff_write on public.bookings for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy bookings_agent_insert on public.bookings for insert to authenticated
  with check (public.is_agent() and hub_id in (select public.my_hub_ids()) and created_by = auth.uid());
create policy bookings_agent_update on public.bookings for update to authenticated
  using (public.is_agent() and hub_id in (select public.my_hub_ids()))
  with check (public.is_agent() and hub_id in (select public.my_hub_ids()));

-- Child tables: read = can see the booking; write = staff, or agent of the booking's hub.
create or replace function public.can_write_booking(p_booking uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_staff() or (
    public.is_agent() and exists (
      select 1 from public.bookings b where b.id = p_booking and b.hub_id in (select public.my_hub_ids())))
$$;

create policy booking_items_read on public.booking_items for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy booking_items_write on public.booking_items for all to authenticated
  using (public.can_write_booking(booking_id)) with check (public.can_write_booking(booking_id));

create policy shipment_boxes_read on public.shipment_boxes for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy shipment_boxes_write on public.shipment_boxes for all to authenticated
  using (public.can_write_booking(booking_id)) with check (public.can_write_booking(booking_id));

create policy status_history_read on public.shipment_status_history for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy status_history_insert on public.shipment_status_history for insert to authenticated
  with check (public.can_write_booking(booking_id));

create policy tracking_events_read on public.tracking_events for select to authenticated
  using (exists (select 1 from public.shipment_boxes sb where sb.id = shipment_box_id));
create policy tracking_events_insert on public.tracking_events for insert to authenticated
  with check (exists (select 1 from public.shipment_boxes sb
                      where sb.id = shipment_box_id and public.can_write_booking(sb.booking_id)));
create policy tracking_events_admin on public.tracking_events for update to authenticated
  using (public.is_manager_or_above()) with check (public.is_manager_or_above());
create policy tracking_events_delete on public.tracking_events for delete to authenticated using (public.is_manager_or_above());

-- ---------- Manifests -----------------------------------------------------
create policy manifests_read on public.manifests for select to authenticated using (
  public.is_staff() or origin_hub_id in (select public.my_hub_ids()) or destination_hub_id in (select public.my_hub_ids()));
create policy manifests_staff on public.manifests for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy manifest_boxes_read on public.manifest_boxes for select to authenticated
  using (exists (select 1 from public.manifests m where m.id = manifest_id));
create policy manifest_boxes_staff on public.manifest_boxes for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- ---------- Shop catalogue (public read) ---------------------------------
create policy categories_read on public.product_categories for select to anon, authenticated using (is_active or public.is_staff());
create policy categories_write on public.product_categories for all to authenticated
  using (public.has_permission('products.manage')) with check (public.has_permission('products.manage'));
create policy products_read on public.products for select to anon, authenticated using (is_active or public.is_staff());
create policy products_write on public.products for all to authenticated
  using (public.has_permission('products.manage')) with check (public.has_permission('products.manage'));
create policy product_images_read on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id and (p.is_active or public.is_staff())));
create policy product_images_write on public.product_images for all to authenticated
  using (public.has_permission('products.manage')) with check (public.has_permission('products.manage'));

-- ---------- Carts & orders (owner only; guest carts handled by server API) ----
create policy carts_owner on public.carts for all to authenticated
  using (customer_id = public.my_customer_id()) with check (customer_id = public.my_customer_id());
create policy carts_staff_read on public.carts for select to authenticated using (public.is_staff());
create policy cart_items_owner on public.cart_items for all to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.customer_id = public.my_customer_id()))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.customer_id = public.my_customer_id()));
create policy cart_items_staff_read on public.cart_items for select to authenticated using (public.is_staff());

create policy orders_read on public.orders for select to authenticated using (public.is_staff() or customer_id = public.my_customer_id());
create policy orders_staff_write on public.orders for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy order_items_staff_write on public.order_items for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- ---------- Payments ------------------------------------------------------
create policy bank_accounts_read on public.bank_accounts for select to anon, authenticated
  using ((is_active and is_public) or public.is_staff());
create policy bank_accounts_admin on public.bank_accounts for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy payments_read on public.payments for select to authenticated using (
  public.is_staff()
  or customer_id = public.my_customer_id()
  or (public.is_agent() and booking_id is not null and exists (
        select 1 from public.bookings b where b.id = booking_id and b.hub_id in (select public.my_hub_ids())))
);
create policy payments_staff_write on public.payments for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy payments_agent_insert on public.payments for insert to authenticated
  with check (public.is_agent() and booking_id is not null and public.can_write_booking(booking_id));

create policy payment_proofs_read on public.payment_proofs for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_id));
create policy payment_proofs_insert on public.payment_proofs for insert to authenticated
  with check (uploaded_by = auth.uid() and status = 'pending'
              and exists (select 1 from public.payments p where p.id = payment_id));
create policy payment_proofs_staff on public.payment_proofs for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy receipts_read on public.receipts for select to authenticated
  using (public.is_staff() or exists (select 1 from public.payments p where p.id = payment_id));
create policy receipts_staff_write on public.receipts for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- ---------- System --------------------------------------------------------
create policy notifications_own_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_staff_insert on public.notifications for insert to authenticated with check (public.is_staff());
revoke update on public.notifications from authenticated;
grant update (is_read, read_at) on public.notifications to authenticated;

create policy settings_public_read on public.company_settings for select to anon, authenticated using (is_public or public.is_staff());
create policy settings_admin on public.company_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_admin());
revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;

-- ---------- Table grants: anon gets read on public reference tables only -----
revoke all on all tables in schema public from anon;
grant select on public.destinations, public.cities, public.services, public.product_categories,
                public.products, public.product_images, public.bank_accounts, public.company_settings to anon;

-- ---------- Realtime -------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.tracking_events, public.shipment_boxes;
  end if;
end $$;
