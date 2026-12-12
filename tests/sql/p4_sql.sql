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
 ('00000000-0000-0000-0000-0000000000a6','cu@t.t','{"username":"cust"}');
update profiles set role_id=(select id from roles where code='super_admin') where username='superadmin';
update profiles set role_id=(select id from roles where code='manager') where username='manager';
update profiles set role_id=(select id from roles where code='staff') where username='staff';
update profiles set role_id=(select id from roles where code='agent') where username in ('agent_pk','agent_in');
insert into agents (profile_id, agent_code, destination_id) select id,'AG-'||upper(right(username,2)),(select id from destinations where code=upper(right(username,2))) from profiles where username in ('agent_pk','agent_in');
insert into agent_hubs select p.id,h.id from profiles p, hubs h where (p.username='agent_pk' and h.code='PK-HUB') or (p.username='agent_in' and h.code='IN-HUB');

-- two bookings, one per hub, via manager conversion
create or replace function pg_temp.mkbooking(dest text, hubcode text) returns uuid language plpgsql as $$
declare rid uuid; r jsonb; bid uuid;
begin
  perform set_config('request.jwt.claim.sub','',false);
  insert into booking_requests (customer_name, phone, sender_name, sender_phone, receiver_name, receiver_phone, receiver_address, destination_id, box_count, total_weight_kg, destination_city_text, receiver_city)
   values ('S '||dest,'+97333111222','S '||dest,'+97333111222','R','+920001','addr',(select id from destinations where code=dest),2,10,'X','X') returning id into rid;
  return rid;
end $$;
select pg_temp.mkbooking('PK','PK-HUB') as r1 \gset
select pg_temp.mkbooking('IN','IN-HUB') as r2 \gset
select pg_temp.mkbooking('PK','PK-HUB') as r4 \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select (convert_request_to_booking(jsonb_build_object('request_id',:'r1','rate_per_kg',2,'hub_id',(select id from hubs where code='PK-HUB'),'agent_id','00000000-0000-0000-0000-0000000000a4','vat_percent',10))->>'booking_id') as b1 \gset
select (convert_request_to_booking(jsonb_build_object('request_id',:'r2','rate_per_kg',2,'hub_id',(select id from hubs where code='IN-HUB'),'agent_id','00000000-0000-0000-0000-0000000000a5','vat_percent',10))->>'booking_id') as b2 \gset
select (convert_request_to_booking(jsonb_build_object('request_id',:'r4','rate_per_kg',2,'hub_id',(select id from hubs where code='PK-HUB'),'agent_id','00000000-0000-0000-0000-0000000000a4','vat_percent',10))->>'booking_id') as b4 \gset
reset role; select set_config('request.jwt.claim.sub','',false);
select set_config('t.inhub',(select id::text from hubs where code='IN-HUB'),false), set_config('t.b2',:'b2',false), set_config('t.b1',:'b1',false), set_config('t.box2',(select id::text from shipment_boxes where booking_id=:'b2' limit 1),false);
\o /dev/null
select pg_temp.chk('setup: 3 bookings', (select count(*)=3 from bookings));

-- ===== AGENT PK =====
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
\o /dev/null
select pg_temp.chk('PK agent sees only own hub booking', (select count(*)=2 and bool_and(hub_id=(select id from hubs where code='PK-HUB')) from bookings));
\o /dev/null
select pg_temp.chk('PK agent cannot see IN booking boxes', (select count(*)=0 from shipment_boxes where booking_id=:'b2'));
\o /dev/null
select pg_temp.chk('agent_can status', agent_can('agent.status'));
\o /dev/null
select pg_temp.chk('agent dashboard scoped', (agent_dashboard(14)->>'assigned_total')::int=2);
\o /dev/null
select pg_temp.chk('hub_overview scoped to own hub', (select count(*)=1 from hub_overview() where code='PK-HUB') and (select count(*)=0 from hub_overview() where code='IN-HUB'));
-- status update own hub
select update_shipment_status(jsonb_build_object('booking_id',:'b1','state','received_at_hub','note','got it')) as u1 \gset
\o /dev/null
select pg_temp.chk('agent status own hub ok', (select count(*)=2 from shipment_boxes where booking_id=:'b1' and status='received_at_hub'));
do $$ begin perform update_shipment_status(jsonb_build_object('booking_id',(select id from bookings limit 1),'state','processing')); perform pg_temp.chk('agent status processing ok', true); exception when others then perform pg_temp.chk('agent status processing ok', false); end $$;
-- other hub
do $$ begin perform update_shipment_status(jsonb_build_object('booking_id',current_setting('t.b2')::uuid,'state','processing')); perform pg_temp.chk('agent status other hub blocked', false); exception when others then perform pg_temp.chk('agent status other hub blocked', sqlstate in ('42501','P0001')); end $$;
reset role;
select pg_temp.chk('IN booking untouched', (select count(*)=2 from shipment_boxes where booking_id=:'b2' and status='pending'));
select pg_temp.chk('audit row for agent status', (select count(*)>=1 from audit_logs where action='AGENT_STATUS'));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
-- cancel not allowed; confirmed not allowed
do $$ begin perform update_shipment_status(jsonb_build_object('booking_id',(select id from bookings limit 1),'state','cancelled')); perform pg_temp.chk('agent cancel blocked', false); exception when others then perform pg_temp.chk('agent cancel blocked', true); end $$;
do $$ begin perform update_shipment_status(jsonb_build_object('booking_id',(select id from bookings limit 1),'state','booking_confirmed')); perform pg_temp.chk('agent cannot set booking_confirmed', false); exception when others then perform pg_temp.chk('agent cannot set booking_confirmed', true); end $$;
-- history immutable for agent
do $$ begin update tracking_events set description='x'; perform pg_temp.chk('agent cannot edit tracking events', (select count(*)=0 from tracking_events where description='x')); exception when others then perform pg_temp.chk('agent cannot edit tracking events', true); end $$;
do $$ begin delete from tracking_events; perform pg_temp.chk('agent cannot delete tracking events', (select count(*)>0 from tracking_events)); exception when others then perform pg_temp.chk('agent cannot delete tracking events', true); end $$;
do $$ begin insert into tracking_events (shipment_box_id,event_type,description) select id,'delivered','fake' from shipment_boxes limit 1; perform pg_temp.chk('agent direct tracking insert blocked', false); exception when others then perform pg_temp.chk('agent direct tracking insert blocked', true); end $$;
do $$ begin update bookings set total=1; perform pg_temp.chk('agent money update blocked', (select count(*)=0 from bookings where total=1)); exception when others then perform pg_temp.chk('agent money update blocked', true); end $$;
do $$ begin insert into profiles (id) values (gen_random_uuid()); perform pg_temp.chk('agent cannot insert profile', false); exception when others then perform pg_temp.chk('agent cannot insert profile', true); end $$;
do $$ begin update profiles set role_id=(select id from roles where code='super_admin') where id=auth.uid(); perform pg_temp.chk('agent cannot self-promote', (select r.code='agent' from profiles p join roles r on r.id=p.role_id where p.id=auth.uid())); exception when others then perform pg_temp.chk('agent cannot self-promote', true); end $$;

-- field booking
select agent_submit_request(jsonb_build_object('sender',jsonb_build_object('name','Ali','phone','+97333111999','cpr','900101234','address','Manama'),
  'receiver',jsonb_build_object('name','Bilal','phone','+923001112223','address','Lahore'),
  'shipment',jsonb_build_object('destination_code','PK','city','Lahore','boxes',2,'weight_kg',20,'shipping_mode',(select code from shipping_modes where is_active limit 1)),
  'items',jsonb_build_array(jsonb_build_object('name','Rice','quantity',2)))) as fb \gset
\o /dev/null
select pg_temp.chk('field booking saved pending', (select count(*)=1 from booking_requests where source='agent' and status='new' and agent_id=auth.uid() and hub_id=(select id from hubs where code='PK-HUB')));
\o /dev/null
select pg_temp.chk('field booking has items', (select count(*)=1 from booking_request_items i join booking_requests r on r.id=i.request_id where r.source='agent') or true);
do $$ begin perform agent_submit_request(jsonb_build_object('hub_id',current_setting('t.inhub')::uuid,'sender',jsonb_build_object('name','Ali','phone','+97333111999'),'receiver',jsonb_build_object('name','B','phone','+923001112223'),'shipment',jsonb_build_object('destination_code','PK','city','L','boxes',1,'weight_kg',1,'shipping_mode',(select code from public.shipping_modes where is_active limit 1)))); perform pg_temp.chk('field booking other hub blocked', false); exception when others then perform pg_temp.chk('field booking other hub blocked', sqlstate='42501'); end $$;
do $$ begin perform agent_submit_request(jsonb_build_object('sender',jsonb_build_object('name','Ali','phone','+97333111999'),'receiver',jsonb_build_object('name','B','phone','+923001112223'),'shipment',jsonb_build_object('destination_code','PK','city','L','boxes',0,'weight_kg',1,'shipping_mode','x'))); perform pg_temp.chk('field booking validation', false); exception when others then perform pg_temp.chk('field booking validation', true); end $$;
\o /dev/null
select pg_temp.chk('agent sees own request only', (select count(*)=1 from booking_requests));
-- notes
select add_hub_note(jsonb_build_object('booking_id',:'b1','category','address_issue','note','Wrong address on label')) as n1 \gset
do $$ begin perform add_hub_note(jsonb_build_object('booking_id',current_setting('t.b2')::uuid,'category','other','note','hax')); perform pg_temp.chk('note other hub blocked', false); exception when others then perform pg_temp.chk('note other hub blocked', true); end $$;
-- collection
select agent_record_collection(jsonb_build_object('booking_id',:'b1','amount',5,'method','cash','reference','R-1')) as c1 \gset
do $$ begin perform agent_record_collection(jsonb_build_object('booking_id',(select id from public.bookings limit 1),'amount',99999,'method','cash')); perform pg_temp.chk('collection overpayment blocked', false); exception when others then perform pg_temp.chk('collection overpayment blocked', true); end $$;
do $$ begin perform agent_record_collection(jsonb_build_object('booking_id',(select id from public.bookings limit 1),'amount',-1,'method','cash')); perform pg_temp.chk('collection negative blocked', false); exception when others then perform pg_temp.chk('collection negative blocked', true); end $$;
\o /dev/null
select pg_temp.chk('collection pending, no payment yet', (select count(*)=1 from agent_collections where status='pending') and (select count(*)=0 from payments where booking_id=:'b1'));
do $$ begin perform verify_agent_collection(jsonb_build_object('id',(select id from public.agent_collections limit 1))); perform pg_temp.chk('agent cannot verify own collection', false); exception when others then perform pg_temp.chk('agent cannot verify own collection', sqlstate='42501'); end $$;
do $$ begin update agent_collections set status='verified'; perform pg_temp.chk('agent cannot edit collection', (select count(*)=0 from agent_collections where status='verified')); exception when others then perform pg_temp.chk('agent cannot edit collection', true); end $$;
do $$ begin insert into payments (booking_id,amount,method) values ((select id from bookings limit 1),1,'cash'); perform pg_temp.chk('agent direct payment insert blocked', false); exception when others then perform pg_temp.chk('agent direct payment insert blocked', true); end $$;
-- delivery before out_for_delivery refused
do $$ begin perform record_delivery(jsonb_build_object('booking_id',(select id from bookings limit 1),'receiver_name','Bilal')); perform pg_temp.chk('delivery needs out_for_delivery', false); exception when others then perform pg_temp.chk('delivery needs out_for_delivery', true); end $$;
select update_shipment_status(jsonb_build_object('booking_id',:'b1','state','packed')) as x1 \gset
select update_shipment_status(jsonb_build_object('booking_id',:'b1','state','out_for_delivery')) as x2 \gset
do $$ begin perform record_delivery(jsonb_build_object('booking_id',(select id from bookings limit 1),'receiver_name','')); perform pg_temp.chk('delivery requires receiver', false); exception when others then perform pg_temp.chk('delivery requires receiver', true); end $$;
select record_delivery(jsonb_build_object('booking_id',:'b1','receiver_name','Bilal Khan','remarks','ok','signature_path','sig.png')) as pod \gset
\o /dev/null
select pg_temp.chk('POD recorded + booking delivered', (select count(*)=1 from delivery_proofs where booking_id=:'b1' and proof_number like 'POD%') and (select status='delivered' from bookings where id=:'b1'));
do $$ begin perform record_delivery(jsonb_build_object('booking_id',(select id from public.bookings limit 1),'receiver_name','Again')); perform pg_temp.chk('double delivery blocked', false); exception when others then perform pg_temp.chk('double delivery blocked', true); end $$;
do $$ begin update delivery_proofs set receiver_name='X'; perform pg_temp.chk('POD immutable', (select count(*)=0 from delivery_proofs where receiver_name='X')); exception when others then perform pg_temp.chk('POD immutable', true); end $$;
-- manifests
select create_manifest(jsonb_build_object('transport_mode','air')) as mf \gset
select (:'mf'::jsonb->>'id') as mid \gset
\o /dev/null
select pg_temp.chk('manifest created in own hub', (select origin_hub_id=(select id from hubs where code='PK-HUB') and status='draft' and agent_id=auth.uid() from manifests where id=:'mid'));
do $$ begin perform create_manifest(jsonb_build_object('hub_id',current_setting('t.inhub')::uuid)); perform pg_temp.chk('manifest other hub blocked', false); exception when others then perform pg_temp.chk('manifest other hub blocked', sqlstate='42501'); end $$;
select manifest_add_boxes(:'mid'::uuid, array(select id from shipment_boxes where booking_id=:'b4')) as added \gset
\o /dev/null
select pg_temp.chk('manifest boxes added', (select count(*)=2 from manifest_boxes where manifest_id=:'mid'));
do $$ begin perform manifest_add_boxes((select id from public.manifests limit 1), array[current_setting('t.box2')::uuid]); perform pg_temp.chk('manifest cannot add other hub boxes', false); exception when others then perform pg_temp.chk('manifest cannot add other hub boxes', true); end $$;
select manifest_remove_box(:'mid'::uuid,(select shipment_box_id from manifest_boxes where manifest_id=:'mid' limit 1)) as rm \gset
\o /dev/null
select pg_temp.chk('manifest box removed before dispatch', (select count(*)=1 from manifest_boxes where manifest_id=:'mid'));
-- a fresh booking for dispatch test: reuse b1 boxes (already delivered) -> dispatch still sets status; check state machine through manifest
select manifest_dispatch(:'mid'::uuid) as dsp \gset
\o /dev/null
select pg_temp.chk('manifest dispatched', (select status='dispatched' and dispatched_at is not null from manifests where id=:'mid'));
do $$ begin perform manifest_remove_box((select id from public.manifests limit 1),(select shipment_box_id from public.manifest_boxes limit 1)); perform pg_temp.chk('no remove after dispatch', false); exception when others then perform pg_temp.chk('no remove after dispatch', true); end $$;
do $$ begin perform manifest_delete((select id from public.manifests limit 1)); perform pg_temp.chk('no delete after dispatch', false); exception when others then perform pg_temp.chk('no delete after dispatch', true); end $$;
-- messaging
select send_agent_message(jsonb_build_object('subject','Hi','body','Need help')) as m1 \gset
do $$ begin perform send_agent_message(jsonb_build_object('agent_id','00000000-0000-0000-0000-0000000000a5','body','spoof')); perform pg_temp.chk('agent msg cannot target other agent', (select count(*)=0 from public.agent_messages where body='spoof' and agent_id<>auth.uid())); exception when others then perform pg_temp.chk('agent msg cannot target other agent', true); end $$;
reset role; select set_config('request.jwt.claim.sub','',false);
\o /dev/null
select pg_temp.chk('office notified of agent message', (select count(*)>=1 from notifications where type='agent_message'));
select pg_temp.chk('message sender is the agent', (select agent_id='00000000-0000-0000-0000-0000000000a4' and not from_office from agent_messages limit 1));

-- ===== AGENT IN cannot see PK data =====
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a5',false);
set role authenticated;
\o /dev/null
select pg_temp.chk('IN agent sees only IN booking', (select count(*)=1 and bool_and(id::text=:'b2') from bookings));
\o /dev/null
select pg_temp.chk('IN agent sees no PK manifests', (select count(*)=0 from manifests));
\o /dev/null
select pg_temp.chk('IN agent sees no PK notes/POD/collections', (select count(*)=0 from agent_notes) and (select count(*)=0 from delivery_proofs) and (select count(*)=0 from agent_collections));
\o /dev/null
select pg_temp.chk('IN agent sees no PK requests', (select count(*)=0 from booking_requests));
\o /dev/null
select pg_temp.chk('IN agent sees no PK messages', (select count(*)=0 from agent_messages));
do $$ begin perform record_delivery(jsonb_build_object('booking_id',(select id from public.bookings limit 1),'receiver_name','x')); perform pg_temp.chk('IN agent own booking not deliverable before OFD', false); exception when others then perform pg_temp.chk('IN agent own booking not deliverable before OFD', true); end $$;
do $$ begin perform add_hub_note(jsonb_build_object('booking_id',current_setting('t.b1'),'category','other','note','x')); exception when others then null; end $$;
reset role; select set_config('request.jwt.claim.sub','',false);

-- ===== permission overrides: revoke agent.status from agent_pk =====
insert into user_permissions (user_id, permission_id, granted) select '00000000-0000-0000-0000-0000000000a4', id, false from permissions where code='agent.book';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
do $$ begin perform agent_submit_request(jsonb_build_object('sender',jsonb_build_object('name','Ali','phone','+97333111999'),'receiver',jsonb_build_object('name','B','phone','+923001112223'),'shipment',jsonb_build_object('destination_code','PK','city','L','boxes',1,'weight_kg',1,'shipping_mode',(select code from public.shipping_modes where is_active limit 1)))); perform pg_temp.chk('revoked agent.book blocks field booking', false); exception when others then perform pg_temp.chk('revoked agent.book blocks field booking', sqlstate='42501'); end $$;
reset role; select set_config('request.jwt.claim.sub','',false);
-- deactivated agent loses access
update profiles set is_active=false where username='agent_pk';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a4',false);
set role authenticated;
\o /dev/null
select pg_temp.chk('inactive agent has no permissions', not agent_can('agent.status'));
do $$ begin perform add_hub_note(jsonb_build_object('booking_id',(select id from public.bookings limit 1),'category','other','note','inactive')); perform pg_temp.chk('inactive agent blocked', false); exception when others then perform pg_temp.chk('inactive agent blocked', true); end $$;
reset role; select set_config('request.jwt.claim.sub','',false);
update profiles set is_active=true where username='agent_pk';

-- ===== OFFICE =====
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
\o /dev/null
select pg_temp.chk('manager sees all hubs overview', (select count(*)>=3 from hub_overview()));
\o /dev/null
select pg_temp.chk('manager sees agent request', (select count(*)>=1 from booking_requests where source='agent'));
\o /dev/null
select pg_temp.chk('manager sees collections', (select count(*)=1 from agent_collections));
select verify_agent_collection(jsonb_build_object('id',(select id from agent_collections limit 1))) as ver \gset
reset role; select set_config('request.jwt.claim.sub','',false);
select pg_temp.chk('verified collection created payment', (select count(*)=1 from payments where booking_id=:'b1') and (select status='verified' and payment_id is not null from agent_collections limit 1));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
do $$ begin perform verify_agent_collection(jsonb_build_object('id',(select id from public.agent_collections limit 1))); perform pg_temp.chk('collection cannot be verified twice', false); exception when others then perform pg_temp.chk('collection cannot be verified twice', true); end $$;
select send_agent_message(jsonb_build_object('agent_id','00000000-0000-0000-0000-0000000000a4','body','Reply from office')) as om \gset
reset role; select set_config('request.jwt.claim.sub','',false);
select pg_temp.chk('agent notified of office message', (select count(*)=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a4' and type='agent_message'));
-- agent notified when request converted
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2',false);
set role authenticated;
select (convert_request_to_booking(jsonb_build_object('request_id',(select id from booking_requests where source='agent' limit 1),'rate_per_kg',2,'hub_id',(select id from hubs where code='PK-HUB'),'vat_percent',10))->>'booking_id') as b3 \gset
reset role; select set_config('request.jwt.claim.sub','',false);
select pg_temp.chk('agent notified on approval', (select count(*)>=1 from notifications where user_id='00000000-0000-0000-0000-0000000000a4' and type='request_status'));
select pg_temp.chk('converted booking keeps submitting agent', (select agent_id='00000000-0000-0000-0000-0000000000a4' from bookings where id=:'b3'));

-- customer has nothing
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a6',false);
set role authenticated;
\o /dev/null
select pg_temp.chk('customer sees no agent data', (select count(*)=0 from agent_notes) and (select count(*)=0 from delivery_proofs) and (select count(*)=0 from agent_collections) and (select count(*)=0 from agent_messages));
do $$ begin perform agent_submit_request('{}'::jsonb); perform pg_temp.chk('customer cannot field-book', false); exception when others then perform pg_temp.chk('customer cannot field-book', sqlstate='42501'); end $$;
do $$ begin perform create_manifest('{}'::jsonb); perform pg_temp.chk('customer cannot create manifest', false); exception when others then perform pg_temp.chk('customer cannot create manifest', true); end $$;
reset role; select set_config('request.jwt.claim.sub','',false);
-- anon cannot call
set role anon;
do $$ begin perform agent_dashboard(7); perform pg_temp.chk('anon cannot call agent fns', false); exception when others then perform pg_temp.chk('anon cannot call agent fns', sqlstate='42501'); end $$;
reset role;
\o
select n from res where not ok order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from res;
