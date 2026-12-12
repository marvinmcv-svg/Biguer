-- Guard checks against a throwaway Postgres: see README → "Probar la base localmente". Expected output is commented in the README.
\set ON_ERROR_STOP 0
-- staff users
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a','owner@x.bo'),('00000000-0000-0000-0000-00000000000b','kitchen@x.bo'),('00000000-0000-0000-0000-00000000000c','cashier@x.bo'),('00000000-0000-0000-0000-00000000000d','mgr2@x.bo');
insert into public.staff values ('00000000-0000-0000-0000-00000000000a','Owner','owner@x.bo',null,'owner',null,true),
 ('00000000-0000-0000-0000-00000000000b','Cocina','kitchen@x.bo',null,'kitchen','santos-dumont',true),
 ('00000000-0000-0000-0000-00000000000c','Caja','cashier@x.bo',null,'cashier','santos-dumont',true),
 ('00000000-0000-0000-0000-00000000000d','Mgr SA','mgr2@x.bo',null,'manager','san-aurelio',true);

set role anon;
\echo == anon place (price override attempt in payload)
select public.place_order('{"client_ref":"t1","channel":"web","store":"santos-dumont","service":"pickup","customer_name":"Ana Pérez","customer_phone":"7123 4567","items":[{"id":"cheese-bacon-d","qty":2,"price":1},{"id":"papas","qty":1}]}') ->> 'total' as total;
\echo == idempotent
select public.place_order('{"client_ref":"t1","channel":"web","store":"santos-dumont","customer_name":"Ana","customer_phone":"71234567","items":[{"id":"papas","qty":1}]}') ->> 'duplicate';
\echo == anon cannot read orders/customers
select count(*) from public.orders;
select count(*) from public.customers;
\echo == anon cannot use phone channel
select public.place_order('{"channel":"phone","store":"santos-dumont","customer_name":"A","customer_phone":"71234567","items":[{"id":"papas"}]}');
\echo == bad phone / unknown item / delivery off
select public.place_order('{"store":"santos-dumont","customer_name":"A","customer_phone":"123","items":[{"id":"papas"}]}');
select public.place_order('{"store":"santos-dumont","customer_name":"A","customer_phone":"71234567","items":[{"id":"nope"}]}');
select public.place_order('{"store":"santos-dumont","service":"delivery","customer_name":"A","customer_phone":"71234567","address":"x","items":[{"id":"papas"}]}');
\echo == anon cannot set status / create staff
select public.set_order_status((select null::uuid), 'ready');
reset role;

-- sold out + paused
insert into public.store_item_availability values ('santos-dumont','crispy-d',false,now(),null);
update public.stores set is_paused = true where id = 'san-aurelio';
set role anon;
\echo == sold out
select public.place_order('{"store":"santos-dumont","customer_name":"A","customer_phone":"71234567","items":[{"id":"crispy-d"}]}');
\echo == paused
select public.place_order('{"store":"san-aurelio","customer_name":"A","customer_phone":"71234567","items":[{"id":"papas"}]}');
\echo == track (no phone in output)
reset role; select tracking_token as tk from public.orders where client_ref='t1' \gset
set role anon; select public.track_order(:'tk');
reset role;
select public.track_order(tracking_token)::text ~ '7123' as leaks_phone from public.orders where client_ref='t1';
\echo == rate limit (5th+)
set role anon;
select public.place_order(('{"client_ref":"r'||g||'","store":"santos-dumont","customer_name":"A","customer_phone":"71234567","items":[{"id":"papas"}]}')::jsonb)->>'ok' from generate_series(1,5) g;
reset role;

\echo == kitchen flow
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select public.set_order_status((select id from public.orders where client_ref='t1'), 'confirmed');
select public.set_order_status((select id from public.orders where client_ref='t1'), 'on_grill');
\echo kitchen cannot cancel / dispatch:
select public.set_order_status((select id from public.orders where client_ref='t1'), 'cancelled', null, 'other');
select public.set_order_status((select id from public.orders where client_ref='t1'), 'out_for_delivery');
\echo kitchen cannot change price directly:
update public.orders set total = 1 where client_ref='t1';
update public.orders set status = 'delivered' where client_ref='t1';
\echo == cashier cannot cancel after grill
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select public.set_order_status((select id from public.orders where client_ref='t1'), 'cancelled', null, 'changed_mind');
\echo cashier can update payment:
update public.orders set payment_method='qr' where client_ref='t1';
\echo == other-store manager sees nothing
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select count(*) as sa_mgr_sees from public.orders;
\echo == owner creates staff, report
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.admin_create_staff('Rider@x.bo','supersecret','Rider Uno','rider','santos-dumont') is not null as created;
select public.admin_create_staff('w@x.bo','short','W','cashier','santos-dumont');
select public.admin_update_staff('00000000-0000-0000-0000-00000000000a','admin',null,true);
select count(*) as owner_sees from public.orders;
select public.report_summary(current_date - 1, current_date + 1)->>'orders' as rep_orders, public.report_summary(current_date-1,current_date+1)->'top_items'->0 as top;
select count(*) as audit_rows from public.audit_log;
reset role;
select status, total, payment_method, order_no, code from public.orders where client_ref='t1';
select orders_count, total_spent from public.customers;
