BEGIN;
SELECT plan(13);
SELECT has_column('public','orders','pricing_snapshot','new orders can retain the original pricing calculation');
SELECT has_function('public','prepare_counter_order_priced',
  ARRAY['uuid','uuid','text','text','text','text','text','text','text','text','jsonb','text','integer','text','integer'],
  'transactional counter order supports expected total');
SELECT ok(NOT has_function_privilege('anon','public.prepare_counter_order_priced(uuid,uuid,text,text,text,text,text,text,text,text,jsonb,text,integer,text,integer)','EXECUTE'),'anonymous cannot price/settle a counter sale');
SELECT ok(has_function_privilege('authenticated','public.prepare_counter_order_priced(uuid,uuid,text,text,text,text,text,text,text,text,jsonb,text,integer,text,integer)','EXECUTE'),'staff enter the internally role-guarded counter RPC');
SELECT is(public.cafe1_food_first_discount(800,571),23,'£8 food £2 drinks: only remaining food receives discount');
SELECT is(public.cafe1_food_first_discount(500,571),0,'voucher covers all food; no drinks discount');
SELECT is(public.cafe1_food_first_discount(600,571),3,'£6 deal incurs 3p juror food discount');
SELECT is(public.cafe1_food_first_discount(1500,1217),28,'authorised extended day allowance');
SELECT is(public.cafe1_food_first_discount(800,0),80,'already-participating juror with no remaining funds');
SELECT has_trigger('public','orders','cafe1_priced_order_benefit','selected benefits reserved on insert');
SELECT has_trigger('public','orders','cafe1_priced_order_benefit_release','abandoned new orders release selected benefits');
SELECT has_trigger('public','orders','cafe1_guard_new_tab_charge','web and counter tab limit guard');
SELECT ok(position('reserve_juror_voucher' in pg_get_functiondef(
  'public.prepare_counter_order_priced(uuid,uuid,text,text,text,text,text,text,text,text,jsonb,text,integer,text,integer)'::regprocedure)) > 0,
  'new till uses the same locked daily voucher reservation as web');
SELECT * FROM finish();
ROLLBACK;
