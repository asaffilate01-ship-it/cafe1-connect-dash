begin;
select plan(7);
select has_column('public','order_items','kds_checked_at','line completion persists');
select ok(not has_function_privilege('anon','public.cafe1_set_kds_item_checked(uuid,uuid,boolean,text,integer,text,uuid,text)','EXECUTE'),'anonymous cannot tick');
select ok(has_function_privilege('authenticated','public.cafe1_set_kds_item_checked(uuid,uuid,boolean,text,integer,text,uuid,text)','EXECUTE'),'signed-in RPC enforces operator role');
insert into public.orders(id,customer_name,customer_phone,type,status,payment_status)
values ('00000000-0000-4000-8000-000000009101','KDS test','','collection','preparing','paid');
select throws_ok($$update public.orders set status='ready' where id='00000000-0000-4000-8000-000000009101'$$,'P0001','Check every kitchen item before marking this order ready','empty ticket cannot be ready');
insert into public.order_items(id,order_id,name,qty,unit_price_cents,kds_checked_at)
values ('00000000-0000-4000-8000-000000009102','00000000-0000-4000-8000-000000009101','Test latte',2,300,now());
select is((select kds_checked_at from public.order_items where id='00000000-0000-4000-8000-000000009102'),null::timestamptz,'new lines cannot arrive already checked');
select throws_ok($$update public.orders set status='ready' where id='00000000-0000-4000-8000-000000009101'$$,'P0001','Check every kitchen item before marking this order ready','unchecked item prevents ready');
select throws_ok($$select public.cafe1_set_kds_item_checked('00000000-0000-4000-8000-000000009101','00000000-0000-4000-8000-000000009102',true,'Test latte',2,null,null,null)$$,'42501','Kitchen or manager access required','no authenticated operator cannot tick');
select * from finish();
rollback;
