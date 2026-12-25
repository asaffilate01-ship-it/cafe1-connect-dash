begin;
select no_plan();
select ok(not has_function_privilege('authenticated','public.cafe1_jury_handover(uuid,uuid,jsonb)','EXECUTE'),'staff cannot bypass validated server pricing');
select ok(not has_table_privilege('anon','public.jury_handovers','SELECT'),'no public receipts');
select ok(not has_table_privilege('authenticated','public.jury_operators','INSERT'),'no self designation');

-- Synthetic court day in this rolled-back session only.
create or replace function public.cafe1_court_today() returns date language sql stable as $$select date '2027-01-05'$$;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('11111111-1111-4111-8111-111111111112');
insert into public.user_roles(user_id,role) values ('11111111-1111-4111-8111-111111111111','staff'),('11111111-1111-4111-8111-111111111112','admin') on conflict do nothing;
insert into public.till_shifts(id,staff_id,terminal,opening_float_cents)
values('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','jury',0);
insert into public.voucher_holders(id,code,active,daily_amount_cents,valid_from,valid_until,pin_hash,attendance_required)
values('33333333-3333-4333-8333-333333333333','TEST12345',true,571,'2027-01-04','2027-01-30',extensions.crypt('543210',extensions.gen_salt('bf')),true);
insert into public.menu_items(id,name,price_cents,active,juror_menu,is_beverage)
values('44444444-4444-4444-8444-444444444444','Synthetic jury meal',400,true,true,false);

create function pg_temp.submit(changes jsonb) returns jsonb language sql as $$
  select public.cafe1_jury_handover('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',
    '{"verified":true,"court":3,"room":"Jury Rooms — St Albans Crown Court","receipt":"DEMO-100","code":"TEST12345","subtotal":400,"items":[{"menu_item_id":"44444444-4444-4444-8444-444444444444","qty":1}],"policy":"later"}'::jsonb||changes);
$$;
select throws_ok($$select pg_temp.submit('{}')$$,'P0001','Manager or designated till staff required','ordinary staff refused');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111112',true);
select public.cafe1_designate_jury_operator('11111111-1111-4111-8111-111111111111','2027-01-06');
select throws_ok($$select pg_temp.submit('{}')$$,'P0001','Check active Juror ID, PIN setup and today’s verified attendance','attendance required');
insert into public.juror_daily_presence(holder_id,for_date,room) values('33333333-3333-4333-8333-333333333333','2027-01-05','Crown');
select throws_ok($$select pg_temp.submit('{"room":"Outside"}')$$,'P0001','Verified court handover required','invalid destination');
select throws_ok($$select pg_temp.submit('{"verified":false}')$$,'P0001','Verified court handover required','no unchecked handover');
select is(pg_temp.submit('{}')->>'voucher','400','fully covered preview');
select is((select count(*) from public.jury_handovers),0::bigint,'preview makes no sale');
select is(pg_temp.submit('{"confirm":{"voucher":400,"discount":0,"excess":0}}')->>'policy','covered','voucher only');
select throws_ok($$select pg_temp.submit('{}')$$,'P0001','Handover already recorded. Check existing orders.','replay refused');
select throws_ok($$select pg_temp.submit('{"receipt":"DEMO-101","confirm":{"voucher":400,"discount":0,"excess":0}}')$$,'P0001','Allowance changed. Review again.','stale quote rejected');
select throws_ok($$select pg_temp.submit('{"receipt":"DEMO-101","policy":"saved_card","confirm":{"voucher":171,"discount":23,"excess":206}}')$$,'P0001','Choose a supported excess payment route','no unauthorised charges');
select is(pg_temp.submit('{"receipt":"DEMO-101","policy":"before_release","confirm":{"voucher":171,"discount":23,"excess":206}}')->>'excess','206','only outstanding excess held');
select throws_ok($$update public.orders set status='preparing' where id in (select order_id from public.jury_handovers where policy='before_release')$$,'P0001','Payment required before release','held order stays out of kitchen');
select is(pg_temp.submit('{"receipt":"DEMO-102","confirm":{"voucher":0,"discount":40,"excess":360}}')->>'policy','later','post-allowance food discount');
select is((select sum(amount_cents) from public.voucher_redemptions where holder_id='33333333-3333-4333-8333-333333333333'),571::bigint,'no excess or duplicates in allowance');
select throws_ok($$update public.orders set type='collection' where id in (select order_id from public.jury_handovers)$$,'P0001','Court handover cannot be redirected','no collection');
select public.cafe1_designate_jury_operator('11111111-1111-4111-8111-111111111111',null);
select throws_ok($$select pg_temp.submit('{}')$$,'P0001','Manager or designated till staff required','revocation takes effect immediately');
select * from finish();
rollback;
