begin;
select plan(4);
update public.promo_codes set listed_on_menu = false;
insert into public.promo_codes(code,active,listed_on_menu,expires_at,starts_at,max_uses,uses) values
('TESTVISIBLE',true,true,now()+interval '1 day',null,5,1),
('TESTPRIVATE',true,false,null,null,null,0),
('TESTPAUSE',false,true,null,null,null,0),
('TESTLATE',true,true,now()-interval '1 minute',null,null,0),
('TESTEARLY',true,true,null,now()+interval '1 hour',null,0),
('TESTFULL',true,true,null,null,2,2);
insert into public.promo_codes(code) values ('TESTDEFAULT');
select ok(has_function_privilege('anon','public.cafe1_menu_offers()','EXECUTE'),'customers can view listed promotions');
select results_eq('select code from public.cafe1_menu_offers()', $$values ('TESTVISIBLE'::text)$$,
  'only explicitly listed, current codes with uses remaining are discoverable');
select is((select listed_on_menu from public.promo_codes where code='TESTDEFAULT'),false,'new codes stay private by default');
select is((select uses from public.promo_codes where code='TESTVISIBLE'),1,'browsing never consumes an offer');
select * from finish();
rollback;
