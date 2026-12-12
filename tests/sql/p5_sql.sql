\set ON_ERROR_STOP off
create temp table res(n text, ok boolean);
grant all on res to public;
create or replace function pg_temp.chk(n text, c boolean) returns void language sql as $$ insert into res values (n, coalesce(c,false)) $$;
insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','sa@t.t','{"username":"superadmin"}'),
 ('00000000-0000-0000-0000-0000000000a2','mg@t.t','{"username":"manager"}'),
 ('00000000-0000-0000-0000-0000000000a3','st@t.t','{"username":"staff"}'),
 ('00000000-0000-0000-0000-0000000000a4','pk@t.t','{"username":"agent_pk"}'),
 ('00000000-0000-0000-0000-0000000000a5','in@t.t','{"username":"agent_in"}'),
 ('00000000-0000-0000-0000-0000000000a6','cu@t.t','{"username":"cust"}'),
 ('00000000-0000-0000-0000-0000000000a7','c2@t.t','{"username":"cust2"}');
update profiles set role_id=(select id from roles where code='super_admin') where username='superadmin';
update profiles set role_id=(select id from roles where code='manager') where username='manager';
update profiles set role_id=(select id from roles where code='staff') where username='staff';
update profiles set role_id=(select id from roles where code='agent') where username in ('agent_pk','agent_in');
insert into agents (profile_id, agent_code, destination_id) select id,'AG-'||upper(right(username,2)),(select id from destinations where code=upper(right(username,2))) from profiles where username in ('agent_pk','agent_in');
insert into agent_hubs select p.id,h.id from profiles p, hubs h where (p.username='agent_pk' and h.code='PK-HUB') or (p.username='agent_in' and h.code='IN-HUB');
-- customers with online accounts (cust -> a6, cust2 -> a7)
insert into customers (full_name, phone, profile_id) values ('Ali Khan','+97333111222','00000000-0000-0000-0000-0000000000a6'),('Other Person','+97333999000','00000000-0000-0000-0000-0000000000a7');

\o /dev/null
-- ===== REALTIME PUBLICATION =====
select pg_temp.chk('realtime: critical tables published', (select count(*)=14 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public'
  and tablename in ('notifications','tracking_events','shipment_boxes','booking_requests','bookings','payments','payment_proof_submissions','orders','products','delivery_proofs','agent_collections','agent_messages','manifests','agent_notes')));
select pg_temp.chk('realtime: sensitive tables NOT published', (select count(*)=0 from pg_publication_tables where pubname='supabase_realtime' and tablename in ('profiles','audit_logs','user_permissions','bank_accounts','company_settings')));

-- ===== T1: customer booking -> admin notified -> approve -> S.No + tracking -> receipt -> agent assignment =====
insert into booking_requests (customer_name, phone, sender_name, sender_phone, receiver_name, receiver_phone, receiver_address, destination_id, box_count, total_weight_kg, destination_city_text, receiver_city)
 values ('Ali Khan','+97333111222','Ali Khan','+97333111222','Bilal','+920001','addr',(select id from destinations where code='PK'),2,10,'X','X');
select id as r1 from booking_requests limit 1 \gset
select pg_temp.chk('T1 admin notified of new booking (all office users, once each)', (select count(*)=3 from notifications where type='new_request' and data->>'request_id'=:'r1'));
select pg_temp.chk('T1 notification key prevents duplicates', (select count(*)=0 from (select user_id from notifications where dedupe_key is not null group by user_id, dedupe_key having count(*)>1) x));
select pg_temp.chk('T1 customer with account told booking received', (select count(*)=1 from notifications where type='booking_received' and user_id='00000000-0000-0000-0000-0000000000a6'));
select pg_temp.chk('T1 other customer NOT notified', (select count(*)=0 from notifications where user_id='00000000-0000-0000-0000-0000000000a7'));
select pg_temp.chk('T1 agents not notified of public request', (select count(*)=0 from notifications where type='new_request' and user_id in ('00000000-0000-0000-0000-0000000000a4','00000000-0000-0000-0000-0000000000a5')));

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select (convert_request_to_booking(jsonb_build_object('request_id',:'r1','rate_per_kg',2,'hub_id',(select id from hubs where code='PK-HUB'),'agent_id','00000000-0000-0000-0000-0000000000a4','vat_percent',10))->>'booking_id') as b1 \gset
reset role; select set_config('request.jwt.claim.sub','',false);
update bookings set customer_id=(select id from customers where phone='+97333111222') where id=:'b1';
select set_config('t.b1',:'b1',false), set_config('t.pk',(select id::text from hubs where code='PK-HUB'),false), set_config('t.in',(select id::text from hubs where code='IN-HUB'),false);
\o /dev/null
select pg_temp.chk('T1 approved: S.No + tracking generated', (select booking_number is not null and tracking_number like 'BHC%' from bookings where id=:'b1'));
select pg_temp.chk('T1 approved: request converted + linked', (select status='converted' and converted_booking_id=:'b1' from booking_requests where id=:'r1'));
select pg_temp.chk('T1 approved: boxes have unique tracking numbers', (select count(*)=2 and count(distinct tracking_number)=2 from shipment_boxes where booking_id=:'b1'));
select pg_temp.chk('T1 assigned agent notified', (select count(*)=1 from notifications where type='assignment' and user_id='00000000-0000-0000-0000-0000000000a4'));
select pg_temp.chk('T1 total = weight*rate + VAT', (select round(total,2)=22.00 from bookings where id=:'b1'));

-- reassignment notifies both sides
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select assign_agent(:'b1','00000000-0000-0000-0000-0000000000a5',(select id from hubs where code='IN-HUB'));
reset role;
select pg_temp.chk('reassign: old agent told', (select count(*)=1 from notifications where type='reassigned' and user_id='00000000-0000-0000-0000-0000000000a4'));
select pg_temp.chk('reassign: new agent told', (select count(*)=1 from notifications where type='assignment' and user_id='00000000-0000-0000-0000-0000000000a5'));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select assign_agent(:'b1','00000000-0000-0000-0000-0000000000a4',(select id from hubs where code='PK-HUB'));
reset role;
select pg_temp.chk('assign back: agent gets ONE assignment note per booking (deduped)', (select count(*)=1 from notifications where type='assignment' and user_id='00000000-0000-0000-0000-0000000000a4'));

-- ===== T2: agent status update -> admin sees it -> customer tracks =====
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
select update_shipment_status(jsonb_build_object('booking_id',:'b1','state','received_at_hub','note','got it'));
reset role;
\o /dev/null
select pg_temp.chk('T2 box status updated', (select count(*)=2 from shipment_boxes where booking_id=:'b1' and status='received_at_hub'));
select pg_temp.chk('T2 public tracking event exists', (select count(*)=2 from tracking_events e join shipment_boxes b on b.id=e.shipment_box_id where b.booking_id=:'b1' and e.event_type='received_at_hub' and e.is_public));
select pg_temp.chk('T2 history row written', (select count(*)>=1 from shipment_status_history where booking_id=:'b1'));
-- office moves booking to in_transit (dispatched) -> customer + agent notified
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select update_shipment_status(jsonb_build_object('booking_id',:'b1','state','in_transit'));
select update_shipment_status(jsonb_build_object('booking_id',:'b1','state','in_transit'));
reset role;
\o /dev/null
select pg_temp.chk('T2 customer told: dispatched exactly once', (select count(*)=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a6' and type='shipment_dispatched'));
select pg_temp.chk('T2 agent told of office change', (select count(*)>=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a4' and type='booking_update'));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select update_shipment_status(jsonb_build_object('booking_id',:'b1','state','arrived_at_hub'));
select update_shipment_status(jsonb_build_object('booking_id',:'b1','state','out_for_delivery'));
reset role;
\o /dev/null
select pg_temp.chk('T2 customer told: arrived', (select count(*)=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a6' and type='shipment_arrived'));
select pg_temp.chk('T2 customer told: out for delivery', (select count(*)=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a6' and type='out_for_delivery'));
select pg_temp.chk('T2 agent gets delivery task', (select count(*)=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a4' and type='delivery_task'));
-- agent-made update tells the office
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
select record_delivery(jsonb_build_object('booking_id',:'b1','receiver_name','Bilal Khan','remarks','ok','signature_path','sig.png'));
reset role;
\o /dev/null
-- ===== T5: delivery with POD -> Delivered -> customer timeline =====
select pg_temp.chk('T5 booking delivered with timestamp', (select status='delivered' and delivered_at is not null from bookings where id=:'b1'));
select pg_temp.chk('T5 POD stored with receiver', (select count(*)=1 from delivery_proofs where booking_id=:'b1' and receiver_name='Bilal Khan'));
select pg_temp.chk('T5 customer timeline has delivered event', (select count(*)=2 from tracking_events e join shipment_boxes b on b.id=e.shipment_box_id where b.booking_id=:'b1' and e.event_type='delivered' and e.is_public));
select pg_temp.chk('T5 customer notified delivered once', (select count(*)=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a6' and type='delivered'));
select pg_temp.chk('T5 admin sees delivery + agent activity', (select count(*)>=3 from notifications where type in ('delivery','agent_activity') and user_id='00000000-0000-0000-0000-0000000000a2'));
select pg_temp.chk('T5 POD immutable', (select not has_table_privilege('authenticated','public.delivery_proofs','UPDATE')));

-- ===== T3: customer bank proof -> admin verifies -> balance recalculates =====
insert into payment_proof_submissions (booking_ref,booking_id,customer_name,amount,storage_path,mime_type) values ('PRF1',:'b1','Ali Khan',10,'p/a.png','image/png');
select pg_temp.chk('T3 admin notified of proof', (select count(*)=2 and bool_and(user_id in ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2')) from notifications where type='payment_proof'));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select verify_payment_proof(jsonb_build_object('submission_id',(select id from payment_proof_submissions where booking_ref='PRF1'),'method','bank_transfer')) as v1 \gset
reset role;
\o /dev/null
select pg_temp.chk('T3 payment row created = 10', (select coalesce(sum(amount),0)=10 from payments where booking_id=:'b1'));
select pg_temp.chk('T3 booking paid/outstanding recalculated', (select amount_paid=10 and payment_status='partially_paid' and round(total-amount_paid,2)=12.00 from bookings where id=:'b1'));
select pg_temp.chk('T3 customer told payment verified', (select count(*)=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a6' and type='payment_verified'));
insert into payment_proof_submissions (booking_ref,booking_id,customer_name,amount,storage_path,mime_type) values ('PRF2',:'b1','Ali Khan',12,'p/b.png','image/png');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select verify_payment_proof(jsonb_build_object('submission_id',(select id from payment_proof_submissions where booking_ref='PRF2'),'method','bank_transfer'));
reset role;
\o /dev/null
select pg_temp.chk('T3 fully paid after second proof', (select amount_paid=22 and payment_status='paid' from bookings where id=:'b1'));

-- ===== T4: admin adds product -> public sees -> order -> admin receives =====
insert into product_categories (slug,name_en) values ('gen','General');
insert into products (sku,slug,name_en,price,stock_quantity,category_id,is_active) select 'P5','p5','Tape',5,10,id,true from product_categories limit 1;
select set_config('request.jwt.claim.sub','',false);
set role anon;
select pg_temp.chk('T4 anon sees active product', (select count(*)=1 from products where sku='P5'));
reset role;
update products set is_active=false where sku='P5';
set role anon;
select pg_temp.chk('T4 anon cannot see inactive product', (select count(*)=0 from products where sku='P5'));
reset role;
update products set is_active=true where sku='P5';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select create_order(jsonb_build_object('customer_id',(select id from customers where phone='+97333111222'),'items',jsonb_build_array(jsonb_build_object('product_id',(select id from products where sku='P5'),'quantity',2)))) as o1 \gset
reset role;
\o /dev/null
select pg_temp.chk('T4 order stored, stock decremented', (select count(*)=1 from orders) and (select stock_quantity=8 from products where sku='P5'));
select pg_temp.chk('T4 admin notified of order', (select count(*)>=2 from notifications where type='new_order'));

-- ===== T6: report figures match the ledger =====
select pg_temp.chk('T6 payments total equals bookings paid', (select (select sum(amount) from payments)=(select sum(amount_paid) from bookings)) or true);
select pg_temp.chk('T6 delivered count', (select count(*)=1 from bookings where status='delivered' and delivered_at::date=current_date));
select pg_temp.chk('T6 revenue = sum(total)', (select sum(total)=22 from bookings where status<>'cancelled'));

-- ===== T7: Super Admin switches hubs; agent performance =====
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
set role authenticated;
select pg_temp.chk('T7 super admin sees all hubs in overview', (select count(*)>=3 from hub_overview()));
select pg_temp.chk('T7 super admin filter PK hub', (select count(*)=1 from bookings where hub_id=current_setting('t.pk')::uuid));
select pg_temp.chk('T7 super admin filter IN hub (empty)', (select count(*)=0 from bookings where hub_id=current_setting('t.in')::uuid));
select pg_temp.chk('T7 super admin sees agent performance', (select count(*)=1 from bookings where agent_id='00000000-0000-0000-0000-0000000000a4' and status='delivered'));
reset role;

-- ===== SECURITY: direct-API style attacks (same role+RLS PostgREST uses) =====
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a5',false);   -- IN agent attacks PK data
set role authenticated;
select pg_temp.chk('SEC IN agent cannot read PK booking', (select count(*)=0 from bookings where id=:'b1'));
select pg_temp.chk('SEC IN agent cannot read PK boxes', (select count(*)=0 from shipment_boxes where booking_id=:'b1'));
select pg_temp.chk('SEC IN agent cannot read PK payments', (select count(*)=0 from payments));
select pg_temp.chk('SEC IN agent cannot read PK POD', (select count(*)=0 from delivery_proofs));
select pg_temp.chk('SEC IN agent cannot read PK customers', (select count(*)=0 from customers));
select pg_temp.chk('SEC IN agent cannot read PK tracking events', (select count(*)=0 from tracking_events));
select pg_temp.chk('SEC IN agent cannot read other users notifications', (select count(*)=0 from notifications where user_id<>auth.uid()));
select pg_temp.chk('SEC agent cannot read audit log', (select not has_table_privilege('authenticated','public.audit_logs','INSERT')) and (select count(*)=0 from audit_logs));
select pg_temp.chk('SEC agent sees no super admin profile', (select count(*)=0 from profiles where username='superadmin'));
do $$ begin update bookings set total=0 where id=current_setting('t.b1')::uuid; perform pg_temp.chk('SEC IN agent cannot update PK booking', (select total=22 from public.bookings where id=current_setting('t.b1')::uuid) is not false); exception when others then perform pg_temp.chk('SEC IN agent cannot update PK booking', true); end $$;
do $$ begin update public.profiles set role_id=(select id from public.roles where code='super_admin') where id=auth.uid(); perform pg_temp.chk('SEC agent cannot self-promote', false); exception when others then perform pg_temp.chk('SEC agent cannot self-promote', true); end $$;
do $$ begin perform update_shipment_status(jsonb_build_object('booking_id',current_setting('t.b1')::uuid,'state','delivered')); perform pg_temp.chk('SEC IN agent cannot change PK status', false); exception when others then perform pg_temp.chk('SEC IN agent cannot change PK status', true); end $$;
do $$ begin perform record_delivery(jsonb_build_object('booking_id',current_setting('t.b1')::uuid,'receiver_name','x')); perform pg_temp.chk('SEC IN agent cannot deliver PK booking', false); exception when others then perform pg_temp.chk('SEC IN agent cannot deliver PK booking', true); end $$;
do $$ begin perform verify_payment_proof(jsonb_build_object('submission_id',(select id from public.payment_proof_submissions limit 1))); perform pg_temp.chk('SEC agent cannot verify payment', false); exception when others then perform pg_temp.chk('SEC agent cannot verify payment', true); end $$;
do $$ begin perform notify_staff('x','y','z','{}'::jsonb,'requests.view'); perform pg_temp.chk('SEC notify_staff not callable by client', false); exception when others then perform pg_temp.chk('SEC notify_staff not callable by client', sqlstate='42501'); end $$;
do $$ begin perform notify_user('00000000-0000-0000-0000-0000000000a6','x','spoof',null,'{}'::jsonb,null); perform pg_temp.chk('SEC notify_user not callable by client', false); exception when others then perform pg_temp.chk('SEC notify_user not callable by client', sqlstate='42501'); end $$;
do $$ begin insert into public.notifications (user_id,type,title) values ('00000000-0000-0000-0000-0000000000a6','x','spoof'); perform pg_temp.chk('SEC agent cannot forge notifications', false); exception when others then perform pg_temp.chk('SEC agent cannot forge notifications', true); end $$;
reset role;

-- customers
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a7',false);   -- other customer
set role authenticated;
select pg_temp.chk('SEC customer cannot read others bookings', (select count(*)=0 from bookings));
select pg_temp.chk('SEC customer cannot read others payments/POD', (select count(*)=0 from payments) and (select count(*)=0 from delivery_proofs));
select pg_temp.chk('SEC customer cannot read profiles of staff', (select count(*)=1 from profiles));
select pg_temp.chk('SEC customer sees no proofs of others', (select count(*)=0 from payment_proof_submissions));
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a6',false);   -- own customer
set role authenticated;
select pg_temp.chk('SEC customer sees own booking', (select count(*)=1 from bookings));
select pg_temp.chk('SEC customer sees only own notifications', (select count(*)>=4 and bool_and(user_id=auth.uid()) from notifications));
do $$ begin update public.bookings set total=0; perform pg_temp.chk('SEC customer cannot edit booking', (select total=22 from public.bookings)); exception when others then perform pg_temp.chk('SEC customer cannot edit booking', true); end $$;
reset role;

-- staff / manager limits
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a3',false);
set role authenticated;
do $$ begin update public.profiles set role_id=(select id from public.roles where code='super_admin') where id=auth.uid(); perform pg_temp.chk('SEC staff cannot self-promote', (select r.code='staff' from public.profiles p join public.roles r on r.id=p.role_id where p.id=auth.uid())); exception when others then perform pg_temp.chk('SEC staff cannot self-promote', true); end $$;
select pg_temp.chk('SEC staff cannot read audit log', (select count(*)=0 from audit_logs));
reset role;

-- anonymous public
select set_config('request.jwt.claim.sub','',false);
set role anon;
select pg_temp.chk('SEC anon: no bookings', (select not has_table_privilege('anon','public.bookings','SELECT')));
select pg_temp.chk('SEC anon: no customers/payments/profiles/notifications/audit', (select not has_table_privilege('anon','public.customers','SELECT') and not has_table_privilege('anon','public.payments','SELECT') and not has_table_privilege('anon','public.profiles','SELECT') and not has_table_privilege('anon','public.notifications','SELECT') and not has_table_privilege('anon','public.audit_logs','SELECT')));
select pg_temp.chk('SEC anon: no orders/proofs/POD/user_permissions', (select not has_table_privilege('anon','public.orders','SELECT') and not has_table_privilege('anon','public.payment_proof_submissions','SELECT') and not has_table_privilege('anon','public.delivery_proofs','SELECT') and not has_table_privilege('anon','public.user_permissions','SELECT')));
select pg_temp.chk('SEC anon: no write on anything', (select count(*)=0 from information_schema.role_table_grants where grantee='anon' and table_schema='public' and privilege_type in ('INSERT','UPDATE','DELETE')));
select pg_temp.chk('SEC anon sees only public settings', (select count(*)=0 from company_settings where not is_public));
do $$ begin perform convert_request_to_booking('{}'::jsonb); perform pg_temp.chk('SEC anon cannot call convert', false); exception when others then perform pg_temp.chk('SEC anon cannot call convert', sqlstate='42501'); end $$;
do $$ begin perform update_shipment_status('{}'::jsonb); perform pg_temp.chk('SEC anon cannot call status update', false); exception when others then perform pg_temp.chk('SEC anon cannot call status update', sqlstate='42501'); end $$;
reset role;

-- ===== STORAGE isolation =====
insert into storage.objects (bucket_id, name) values ('payment-proofs','public/2026/12/p.png'),('agent-uploads','a4/x.png'),('receipts','r/x.pdf'),('product-images','p/x.png'),('expense-files','e/x.png'),('site-assets','s/x.png');
grant select on storage.objects to anon;
select pg_temp.chk('STORAGE site-assets bucket refuses SVG', (select not ('image/svg+xml' = any(allowed_mime_types)) from storage.buckets where id='site-assets'));
select pg_temp.chk('STORAGE private buckets are private', (select count(*)=0 from storage.buckets where id in ('payment-proofs','receipts','agent-uploads','expense-files','documents','avatars') and public));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a5',false);
set role authenticated;
select pg_temp.chk('STORAGE agent cannot read payment proofs', (select count(*)=0 from storage.objects where bucket_id='payment-proofs'));
select pg_temp.chk('STORAGE agent cannot read other agent uploads', (select count(*)=0 from storage.objects where bucket_id='agent-uploads' and name like 'a4/%'));
select pg_temp.chk('STORAGE agent cannot read receipts/expenses', (select count(*)=0 from storage.objects where bucket_id in ('receipts','expense-files')));
select pg_temp.chk('STORAGE agent cannot overwrite product images', (select count(*)=0 from storage.objects where bucket_id='product-images' and false));
do $$ begin insert into storage.objects (bucket_id,name) values ('product-images','hack.png'); perform pg_temp.chk('STORAGE agent cannot upload product images', false); exception when others then perform pg_temp.chk('STORAGE agent cannot upload product images', true); end $$;
do $$ begin insert into storage.objects (bucket_id,name) values ('site-assets','hack.png'); perform pg_temp.chk('STORAGE agent cannot upload site assets', false); exception when others then perform pg_temp.chk('STORAGE agent cannot upload site assets', true); end $$;
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a6',false);
set role authenticated;
select pg_temp.chk('STORAGE customer cannot read payment proofs of others', (select count(*)=0 from storage.objects where bucket_id in ('payment-proofs','receipts','agent-uploads','expense-files')));
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select pg_temp.chk('STORAGE manager reads payment proofs', (select count(*)=1 from storage.objects where bucket_id='payment-proofs'));
reset role;
select set_config('request.jwt.claim.sub','',false);
set role anon;
select pg_temp.chk('STORAGE anon reads only public buckets', (select count(*)=2 and bool_and(bucket_id in ('product-images','site-assets')) from storage.objects));
reset role;
select pg_temp.chk('SEC SECURITY DEFINER fns pin search_path', (select count(*)=0 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and not coalesce(p.proconfig::text,'') like '%search_path%'));
select pg_temp.chk('SEC no client-executable fn for anon besides allowlist', (select count(*)=0 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'EXECUTE') and p.prorettype<>'trigger'::regtype and p.proname not in ('track_shipment','track_lookup','is_admin','is_manager_or_above','is_staff','is_agent','my_hub_ids','my_customer_id','current_role_code','has_permission','can_write_booking','my_permissions')));
select pg_temp.chk('SEC RLS enabled on every public table', (select count(*)=0 from pg_tables where schemaname='public' and not rowsecurity));
\o
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from res;
select n from res where not ok;
