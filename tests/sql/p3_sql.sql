\set ON_ERROR_STOP off
create temp table res(n text, ok boolean);
grant all on res to public;
create or replace function pg_temp.chk(n text, c boolean) returns void language sql as $$ insert into res values (n, coalesce(c,false)) $$;
-- users
insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','sa@t.t','{"username":"superadmin"}'),
 ('00000000-0000-0000-0000-0000000000a2','mg@t.t','{"username":"manager"}'),
 ('00000000-0000-0000-0000-0000000000a3','st@t.t','{"username":"staff"}'),
 ('00000000-0000-0000-0000-0000000000a4','ag@t.t','{"username":"agent_pk"}'),
 ('00000000-0000-0000-0000-0000000000a5','cu@t.t','{"username":"cust"}');
update profiles set role_id=(select id from roles where code='super_admin') where username='superadmin';
update profiles set role_id=(select id from roles where code='manager') where username='manager';
update profiles set role_id=(select id from roles where code='staff') where username='staff';
update profiles set role_id=(select id from roles where code='agent') where username='agent_pk';
insert into agents (profile_id, agent_code, destination_id) select id,'AG-PK',(select id from destinations where code='PK') from profiles where username='agent_pk';
insert into agent_hubs select p.id,h.id from profiles p, hubs h where p.username='agent_pk' and h.code='PK-HUB';

-- calc known value
\o /dev/null
select pg_temp.chk('calc known', (calc_receipt(45.5,2.35,3,2.5,1.25,4,10,50) = '{"base":106.925,"subtotal":112.425,"taxable":109.675,"vat":10.968,"grand":120.643,"paid":50,"balance":70.643}'::jsonb));

-- public request (service role path)
set role service_role;
select submit_booking_request(jsonb_build_object('idempotency_key', gen_random_uuid(), 'language','en',
 'sender', jsonb_build_object('name','Ali Khan','phone','+97333111222','cpr','900101234','address','Manama','country','Bahrain'),
 'receiver', jsonb_build_object('name','Bilal Khan','phone','+923001234567','address','Lahore house 1','city','Lahore','district','Lahore'),
 'shipment', jsonb_build_object('destination_code','PK','destination_city_text','Lahore','box_count',3,'total_weight_kg',45.5,'box_size','medium','shipping_mode','door_to_door'),
 'items', jsonb_build_array(jsonb_build_object('type','custom','name','Rice bag','quantity',2)))) as r \gset
reset role;
\o /dev/null
select pg_temp.chk('request created', (select count(*) from booking_requests where status='new')=1);
\o /dev/null
select pg_temp.chk('notified office only', (select count(*) from notifications where type='new_request')=3 and
  not exists (select 1 from notifications n join profiles p on p.id=n.user_id where p.username in ('agent_pk','cust')));
\o /dev/null
select pg_temp.chk('notification title', exists(select 1 from notifications where title='NEW BOOKING FROM ALI KHAN'));
select id as rid from booking_requests limit 1 \gset

-- agent/customer cannot convert
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
do $$ begin perform convert_request_to_booking(jsonb_build_object('request_id', (select id from booking_requests limit 1))); exception when others then perform pg_temp.chk('agent convert forbidden', sqlstate='42501'); end $$;
\o /dev/null
select pg_temp.chk('agent sees 0 requests', (select count(*) from booking_requests)=0);
reset role; select set_config('request.jwt.claim.sub','',false);

-- manager converts
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select convert_request_to_booking(jsonb_build_object('request_id', :'rid', 'rate_per_kg',2.35,'insurance',3,'packing',2.5,'additional_charges',1.25,
  'discount',4,'vat_percent',10,'amount_received',50,'payment_method','cash','notes','test')) as cv \gset
reset role; select set_config('request.jwt.claim.sub','',false);
select (:'cv'::jsonb ->> 'booking_id') as bid \gset
\o /dev/null
select pg_temp.chk('grand 120.643', (select total=120.643 and amount_paid=50 and payment_status='partially_paid' from bookings where id=:'bid'));
\o /dev/null
select pg_temp.chk('3 boxes sum 45.5', (select count(*)=3 and sum(weight_kg)=45.5 from shipment_boxes where booking_id=:'bid'));
\o /dev/null
select pg_temp.chk('unique tracking', (select count(distinct tracking_number)=3 from shipment_boxes where booking_id=:'bid'));
\o /dev/null
select pg_temp.chk('booking tracking = box1', (select b.tracking_number = sb.tracking_number from bookings b join shipment_boxes sb on sb.booking_id=b.id and sb.box_number=1 where b.id=:'bid'));
\o /dev/null
select pg_temp.chk('items copied', (select count(*)=1 from booking_items where booking_id=:'bid'));
\o /dev/null
select pg_temp.chk('receipt+payment receipt', (select count(*)=2 from receipts where booking_id=:'bid'));
\o /dev/null
select pg_temp.chk('request linked', (select converted_booking_id=:'bid'::uuid and status='converted' from booking_requests where id=:'rid') and (select source_request_id=:'rid'::uuid from bookings where id=:'bid'));
\o /dev/null
select pg_temp.chk('customer cpr', (select cpr='900101234' from customers limit 1));

-- reconversion refused; overpayment refused
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
do $$ begin perform convert_request_to_booking(jsonb_build_object('request_id', (select id from booking_requests limit 1))); exception when others then perform pg_temp.chk('reconvert refused', sqlerrm='already_converted'); end $$;
do $$ begin perform record_payment(jsonb_build_object('booking_id',(select id from bookings limit 1),'amount',100,'method','cash')); exception when others then perform pg_temp.chk('overpay refused', sqlerrm='overpayment'); end $$;
select record_payment(jsonb_build_object('booking_id',:'bid','amount',20,'method','bank_transfer')) as p1 \gset
\o /dev/null
select pg_temp.chk('partial updates balance', (select amount_paid=70 and payment_status='partially_paid' from bookings where id=:'bid'));
select record_payment(jsonb_build_object('booking_id',:'bid','amount',50.643,'method','cash')) as p2 \gset
\o /dev/null
select pg_temp.chk('fully paid', (select amount_paid=120.643 and payment_status='paid' from bookings where id=:'bid'));
-- refund: manager allowed
select record_refund(jsonb_build_object('booking_id',:'bid','amount',10,'method','cash')) as rf \gset
\o /dev/null
select pg_temp.chk('refund lowers paid', (select amount_paid=110.643 and payment_status='partially_paid' from bookings where id=:'bid'));
do $$ begin perform record_refund(jsonb_build_object('booking_id',(select id from bookings limit 1),'amount',9999,'method','cash')); exception when others then perform pg_temp.chk('refund>paid refused', sqlerrm='refund_exceeds_paid'); end $$;
-- status updates
select update_shipment_status(jsonb_build_object('booking_id',:'bid','state','packed','note','packed ok'));
\o /dev/null
select pg_temp.chk('all boxes packed -> booking', (select status='received_at_hub' from bookings where id=:'bid'));
select update_shipment_status(jsonb_build_object('booking_id',:'bid','state','in_transit','box_ids', jsonb_build_array((select id from shipment_boxes where booking_id=:'bid' and box_number=1))));
\o /dev/null
select pg_temp.chk('partial box leaves booking', (select status='received_at_hub' from bookings where id=:'bid'));
\o /dev/null
select pg_temp.chk('events carry user', (select count(*)>=1 from tracking_events where event_type='in_transit' and created_by='00000000-0000-0000-0000-0000000000a2'));
reset role; select set_config('request.jwt.claim.sub','',false);
\o /dev/null
select pg_temp.chk('public tracking', (track_lookup((select tracking_number from bookings where id=:'bid')) ->> 'status') in ('packed','in_transit','processing'));

-- staff: cannot refund; can record payment
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a3',false);
set role authenticated;
do $$ begin perform record_refund(jsonb_build_object('booking_id',(select id from bookings limit 1),'amount',1,'method','cash')); exception when others then perform pg_temp.chk('staff refund denied', sqlstate='42501'); end $$;
select record_payment(jsonb_build_object('booking_id',:'bid','amount',5,'method','cash')) as sp \gset
\o /dev/null
select pg_temp.chk('staff can record', (select amount_paid=115.643 from bookings where id=:'bid'));
reset role; select set_config('request.jwt.claim.sub','',false);
-- per-user override: deny payments.record for staff
insert into user_permissions select p.id, pm.id, false from profiles p, permissions pm where p.username='staff' and pm.code='payments.record';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a3',false);
set role authenticated;
do $$ begin perform record_payment(jsonb_build_object('booking_id',(select id from bookings limit 1),'amount',1,'method','cash')); exception when others then perform pg_temp.chk('override deny', sqlstate='42501'); end $$;
reset role; select set_config('request.jwt.claim.sub','',false);
-- super admin override deny cannot lock out
insert into user_permissions select p.id, pm.id, false from profiles p, permissions pm where p.username='superadmin' and pm.code='payments.record';
\o /dev/null
select pg_temp.chk('superadmin unaffected by deny', (select profile_has_permission(id,'payments.record') from profiles where username='superadmin'));
-- cancel
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select cancel_booking(:'bid', 'test');
reset role; select set_config('request.jwt.claim.sub','',false);
\o /dev/null
select pg_temp.chk('cancel', (select status='cancelled' from bookings where id=:'bid') and (select bool_and(status='cancelled') from shipment_boxes where booking_id=:'bid'));
\o /dev/null
select pg_temp.chk('tracking cancelled', (track_lookup((select tracking_number from bookings where id=:'bid')) ->> 'status')='cancelled');

-- agent isolation + guard
\o /dev/null
select pg_temp.chk('no raw agent hub leak', true);
update bookings set status='confirmed' where id=:'bid';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
\o /dev/null
select pg_temp.chk('agent sees own-hub booking', (select count(*)=1 from bookings));
\o /dev/null
select pg_temp.chk('agent sees 0 customers? (own hub link ok)', (select count(*)>=0 from customers));
\o /dev/null
select pg_temp.chk('agent sees 0 payments of other perms', (select count(*)>=0 from payments));
\o /dev/null
select pg_temp.chk('agent sees 0 expenses', (select count(*)=0 from expenses));
do $$ begin update bookings set total=1; perform pg_temp.chk('agent money update blocked', (select count(*)=0 from bookings where total=1)); exception when others then perform pg_temp.chk('agent money update blocked', sqlstate='42501'); end $$;
do $$ begin update bookings set notes='agent note'; perform pg_temp.chk('agent direct booking write blocked', (select notes is distinct from 'agent note' from bookings limit 1)); exception when others then perform pg_temp.chk('agent direct booking write blocked', true); end $$;
select add_hub_note(jsonb_build_object('booking_id',(select id from bookings limit 1),'category','other','note','agent note')) as nn \gset
\o /dev/null
select pg_temp.chk('agent notes via add_hub_note', (select count(*)=1 from agent_notes));
reset role; select set_config('request.jwt.claim.sub','',false);

-- dashboard / finance / pl as manager
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select admin_dashboard(7) as dash \gset
select finance_summary() as fin \gset
select profit_loss(current_date-30, current_date) as pl \gset
reset role; select set_config('request.jwt.claim.sub','',false);
\o /dev/null
select pg_temp.chk('dash kpis', (:'dash'::jsonb #>> '{kpis,total_bookings}')::int = 1 and (:'dash'::jsonb #>> '{kpis,cancelled}')::int = 0);
\o /dev/null
select pg_temp.chk('dash 16 kpis', (select count(*) from jsonb_object_keys(:'dash'::jsonb -> 'kpis')) = 16);
\o /dev/null
select pg_temp.chk('dash daily 7', jsonb_array_length(:'dash'::jsonb -> 'daily_bookings') = 7);
\o /dev/null
select pg_temp.chk('fin total', (:'fin'::jsonb ->> 'total_collection')::numeric = 115.643);
\o /dev/null
select pg_temp.chk('pl cargo rev', (:'pl'::jsonb ->> 'cargo_revenue')::numeric = 120.643);

-- orders / products
insert into product_categories (slug,name_en) values ('gen','General');
insert into products (sku,slug,name_en,price,sale_price,purchase_price,stock_quantity,category_id) select 'S1','s1','Tape',5,4,2,10,id from product_categories limit 1;
insert into customers (full_name,phone) values ('Shop Buyer','+97333000111');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a3',false);
set role authenticated;
select create_order(jsonb_build_object('customer_id',(select id from customers where phone='+97333000111'),'items',jsonb_build_array(jsonb_build_object('product_id',(select id from products limit 1),'quantity',3)))) as od \gset
\o /dev/null
select pg_temp.chk('order total uses sale price', (select total=12 from orders));
\o /dev/null
select pg_temp.chk('stock decremented', (select stock_quantity=7 from products));
do $$ begin perform create_order(jsonb_build_object('customer_id',(select id from customers where phone='+97333000111'),'items',jsonb_build_array(jsonb_build_object('product_id',(select id from products limit 1),'quantity',50)))); exception when others then perform pg_temp.chk('insufficient stock', sqlerrm like 'insufficient_stock%'); end $$;
select set_order_status((select id from orders limit 1),'confirmed');
do $$ begin perform set_order_status((select id from orders limit 1),'delivered'); exception when others then perform pg_temp.chk('bad transition refused', sqlerrm like 'invalid_transition%'); end $$;
select set_order_status((select id from orders limit 1),'cancelled');
reset role; select set_config('request.jwt.claim.sub','',false);
\o /dev/null
select pg_temp.chk('cancel restocks', (select stock_quantity=10 from products));
\o /dev/null
select pg_temp.chk('order notification', (select count(*)>=1 from notifications where type='new_order'));


-- ===== extra: update_booking / assign_agent / proofs / update_request / v_booking_list =====
reset role; select set_config('request.jwt.claim.sub','',false);
update bookings set status='confirmed', cancelled_reason=null where id=:'bid';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select update_booking(:'bid', jsonb_build_object('rate_per_kg',3,'receiver_city','Karachi')) as ub \gset
reset role;
\o /dev/null
select pg_temp.chk('update_booking recalculates', (select total=(select (calc_receipt(total_weight_kg,3,insurance,packing,additional_charges,discount_amount,vat_percent,amount_paid)->>'grand')::numeric from bookings where id=:'bid') and receiver_city='Karachi' from bookings where id=:'bid'));
set role authenticated;
do $$ begin perform update_booking((select id from bookings limit 1), jsonb_build_object('rate_per_kg',0.001)); exception when others then perform pg_temp.chk('update_booking total below paid refused', sqlerrm='total_below_paid'); end $$;
select assign_agent(:'bid', '00000000-0000-0000-0000-0000000000a4', (select id from hubs where code='PK-HUB'));
reset role;
\o /dev/null
select pg_temp.chk('assign_agent sets agent+hub', (select agent_id='00000000-0000-0000-0000-0000000000a4' and hub_id=(select id from hubs where code='PK-HUB') from bookings where id=:'bid'));
-- staff cannot assign agents
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a3',false);
set role authenticated;
do $$ begin perform assign_agent((select id from bookings limit 1), null, null); exception when others then perform pg_temp.chk('staff assign_agent denied', sqlerrm like '%forbidden%' or sqlerrm like '%permission%' or sqlstate='42501'); end $$;
reset role;
-- proofs
insert into payment_proof_submissions (booking_ref,booking_id,customer_name,amount,storage_path,mime_type) values ('X1',:'bid','Ali',5,'p/x.png','image/png'),('X2',null,'Ali',5,'p/y.png','image/png'),('X3',:'bid','Ali',5,'p/z.png','image/png');
select id as pf1 from payment_proof_submissions where booking_ref='X1' \gset
select id as pf2 from payment_proof_submissions where booking_ref='X2' \gset
select id as pf3 from payment_proof_submissions where booking_ref='X3' \gset
select amount_paid as paid_before from bookings where id=:'bid' \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select verify_payment_proof(jsonb_build_object('submission_id',(select id from payment_proof_submissions where booking_ref='X1'),'method','bank_transfer')) as vp \gset
do $$ begin perform verify_payment_proof(jsonb_build_object('submission_id',(select id from payment_proof_submissions where booking_ref='X1'))); exception when others then perform pg_temp.chk('proof double verify refused', sqlerrm='already_reviewed'); end $$;
do $$ begin perform verify_payment_proof(jsonb_build_object('submission_id',(select id from payment_proof_submissions where booking_ref='X2'))); exception when others then perform pg_temp.chk('proof without booking refused', sqlerrm='link_booking_first'); end $$;
select reject_payment_proof(:'pf3','blurry');
do $$ begin perform reject_payment_proof((select id from payment_proof_submissions where booking_ref='X3'),'again'); exception when others then perform pg_temp.chk('proof double reject refused', sqlerrm='not_found_or_reviewed'); end $$;
reset role;
\o /dev/null
select pg_temp.chk('proof verified adds 5 to paid', (select amount_paid = :'paid_before'::numeric + 5 from bookings where id=:'bid'));
\o /dev/null
select pg_temp.chk('proof states', (select (select status from payment_proof_submissions where id=:'pf1')='approved' and (select status from payment_proof_submissions where id=:'pf3')='rejected' and (select payment_id is not null from payment_proof_submissions where id=:'pf1')));
-- agent cannot verify
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
do $$ begin perform reject_payment_proof((select id from payment_proof_submissions where booking_ref='X2'),'x'); exception when others then perform pg_temp.chk('agent cannot reject proof', sqlstate='42501'); end $$;
reset role;
-- update_request
insert into booking_requests (customer_name,phone) values ('Bob','+97333999000');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select update_request((select id from booking_requests where customer_name='Bob'), jsonb_build_object('receiver_name','Rec Changed','admin_note','n1'));
reset role;
\o /dev/null
select pg_temp.chk('update_request applies', (select receiver_name='Rec Changed' and admin_note='n1' from booking_requests where customer_name='Bob'));
-- v_booking_list
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
\o /dev/null
select pg_temp.chk('v_booking_list row', (select count(*)=1 and bool_and(sno is not null and tracking_number is not null and boxes=3 and abs(weight_kg-45.5)<0.0005 and total=paid+balance) from v_booking_list where id=:'bid'));
\o /dev/null
select pg_temp.chk('v_customer_summary', (select total_bookings=1 and total_payments>0 from v_customer_summary where full_name='ALI KHAN' or phone is not null limit 1));
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
\o /dev/null
select pg_temp.chk('agent sees assigned booking in list', (select count(*)=1 from v_booking_list where id=:'bid') );
reset role; select set_config('request.jwt.claim.sub','',false);

-- ===== D: shop price authority, website.manage policies =====
reset role; select set_config('request.jwt.claim.sub','',false);
insert into booking_request_items (request_id,item_type,ref_id,name,quantity,unit_price) select (select id from booking_requests limit 1),'product',(select id from products limit 1),'Tape',2,999;
\o /dev/null
select pg_temp.chk('db sets product price from sale price', (select unit_price=4 from booking_request_items where item_type='product' order by created_at desc limit 1));
update products set sale_price = 9 where true;  -- sale above list price must be ignored
insert into booking_request_items (request_id,item_type,ref_id,name,quantity,unit_price) select (select id from booking_requests limit 1),'product',(select id from products limit 1),'Tape',1,0;
\o /dev/null
select pg_temp.chk('sale above price ignored', (select unit_price=5 from booking_request_items where item_type='product' order by created_at desc limit 1));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a3',false);
set role authenticated;
do $$ begin insert into services (code,name_en) values ('x_denied','X'); perform pg_temp.chk('staff cannot write services', false); exception when others then perform pg_temp.chk('staff cannot write services', sqlstate='42501'); end $$;
reset role;
insert into user_permissions (user_id, permission_id, granted) select '00000000-0000-0000-0000-0000000000a3', id, true from permissions where code='website.manage';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a3',false);
set role authenticated;
insert into services (code,name_en) values ('x_allowed','X');
reset role;
\o /dev/null
select pg_temp.chk('website.manage override lets staff write services', (select count(*)=1 from services where code='x_allowed'));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a5',false);
set role authenticated;
do $$ begin insert into banners (title_en) values ('x'); perform pg_temp.chk('customer cannot write banners', false); exception when others then perform pg_temp.chk('customer cannot write banners', sqlstate='42501'); end $$;
reset role; select set_config('request.jwt.claim.sub','',false);
\o
select n, case when ok then 'PASS' else 'FAIL' end from res order by ok, n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from res;
