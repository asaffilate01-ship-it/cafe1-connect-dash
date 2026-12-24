-- A browser filter alone cannot keep private meals out of the public API.
create policy cafe1_guest_meals on public.menu_items as restrictive for select to anon
using (not juror_menu);
create policy cafe1_guest_options on public.menu_modifiers as restrictive for select to anon
using (item_id is null or exists(select 1 from public.menu_items m where m.id=item_id));
create policy cafe1_private_meals on public.menu_items as restrictive for select to authenticated
using (not juror_menu or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'staff'));
create policy cafe1_private_options on public.menu_modifiers as restrictive for select to authenticated
using (item_id is null or exists(select 1 from public.menu_items m where m.id=item_id)
 or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'staff'));
grant select(id,active,juror_menu,allergens) on public.menu_items to anon,authenticated;

create table cafe1_inbound.setup_log (
 id uuid primary key default gen_random_uuid(), actor uuid not null, action text not null,
 details jsonb not null, created_at timestamptz not null default now()
);
alter table cafe1_inbound.setup_log enable row level security;
revoke all on cafe1_inbound.setup_log from public,anon,authenticated;
create table cafe1_inbound.storage_assets(
 item_id uuid primary key references public.inventory_items, token uuid not null
);
alter table cafe1_inbound.storage_assets enable row level security;
revoke all on cafe1_inbound.storage_assets from public,anon,authenticated;
create function public.cafe1_setup(_actor uuid,_spec jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare site constant uuid := 'cafe1000-0000-4000-8000-000000000001';
 cmd text := _spec->>'action'; dish public.menu_items%rowtype; meal uuid;
 amount int; drinks uuid[]; stock uuid[]; changed int; result jsonb;
begin
 if public.has_role(_actor,'admin') is not true then raise exception 'Manager required'; end if;
 if cmd='status' then
  return jsonb_build_object(
    'hot',coalesce((select jsonb_agg(h.menu_id) from cafe1_inbound.hot_drinks h join public.menu_items m on m.id=h.menu_id where m.site_id=site),'[]'::jsonb),
    'mapping',coalesce((select jsonb_object_agg(kind,item_id) from cafe1_inbound.packaging where site_id=site),'{}'::jsonb),
    'assets',coalesce((select jsonb_object_agg(a.item_id,a.token) from cafe1_inbound.storage_assets a join public.inventory_items i on i.id=a.item_id where i.site_id=site),'{}'::jsonb),
    'inbox',coalesce((select jsonb_agg(r) from (select location_id,event_id,external_order,event_at,review_summary from cafe1_inbound.receipts where processed_at is null order by event_at,event_id limit 30) r),'[]'::jsonb),
    'queue',(select count(*) from cafe1_inbound.stock_events where site_id=site and sent_at is null),
    'receipts',(select count(*) from cafe1_inbound.receipts where processed_at is null),
    'history',coalesce((select jsonb_agg(r) from (select action,created_at,details->>'name' as name from cafe1_inbound.setup_log order by created_at desc limit 5) r),'[]'::jsonb)
  );
 end if;
 perform pg_advisory_xact_lock(hashtext('cafe1.setup'));
 if cmd='meal' then
  amount:=(_spec->>'price')::int;
  select * into dish from public.menu_items where id=(_spec->>'source')::uuid and site_id=site and active and not juror_menu and not is_beverage for update;
  if not found or amount is null or amount not between 1 and 600 or _spec->>'checked' is distinct from 'true'
    or dish.updated_at is distinct from (_spec->>'version')::timestamptz or nullif(trim(_spec->>'portion'),'') is null
    then raise exception 'Review the meal, price and allergens'; end if;
  if exists(select from public.menu_items where site_id=site and juror_menu and lower(name)=lower(dish.name||' · Jury meal')) then raise exception 'This meal already exists'; end if;
  if exists(select from public.menu_modifiers where active and (item_id=dish.id or (item_id is null and category_id=dish.category_id)) and (required or min_selections>0)) then raise exception 'Choose a meal without required extras'; end if;
  insert into public.menu_items(site_id,name,description,price_cents,active,juror_menu,is_veg,portion_note,allergens,prep_type,needs_cooking,station_code,prep_seconds)
  values(site,dish.name||' · Jury meal',trim(_spec->>'portion')||'. Includes water or squash.',amount,false,true,dish.is_veg,trim(_spec->>'portion'),dish.allergens,dish.prep_type,dish.needs_cooking,dish.station_code,dish.prep_seconds)
  returning id into meal;
  insert into public.menu_modifiers(item_id,name,price_cents,group_name,group_type,required,min_selections,max_selections,is_veg)
    values(meal,'Water',0,'Included drink','single',true,1,1,true),(meal,'Squash',0,'Included drink','single',true,1,1,true);
  result:=jsonb_build_object('id',meal,'name',dish.name);
 elsif cmd in ('publish','withdraw') then
  select * into dish from public.menu_items where id=(_spec->>'id')::uuid and site_id=site and juror_menu for update;
  if not found or dish.updated_at is distinct from (_spec->>'version')::timestamptz or dish.active=(cmd='publish') then raise exception 'Refresh the meal'; end if;
  if cmd='publish' and (dish.price_cents not between 1 and 600 or _spec->>'checked' is distinct from 'true' or dish.category_id is not null or
   (select count(*) from public.menu_modifiers where item_id=dish.id and active)<>2 or
   (select count(distinct name) from public.menu_modifiers where item_id=dish.id and active and name in ('Water','Squash') and price_cents=0 and group_name='Included drink' and required and min_selections=1 and max_selections=1 and group_type='single')<>2)
  then raise exception 'Check price, drink options and meal details'; end if;
  update public.menu_items set active=cmd='publish',updated_at=now() where id=dish.id;
  result:=jsonb_build_object('id',dish.id,'name',dish.name);
 elsif cmd='supplies' then
  insert into public.inventory_items(site_id,sku,name,unit,quantity_on_hand,reorder_level,cost_per_unit_cents,active)
  select site,'C1-'||v.code,v.label,v.unit,0,0,0,true from (values
   ('SET','Wooden cutlery set','each'),('CUP','Hot drink cup','each'),('LID','Hot drink lid','each'),
   ('NAP','Napkins','each'),('CLOTH','Cleaning cloth','each'),('WASH','Washing-up liquid','ml'),('TISSUE','Tissues','pack')
  ) v(code,label,unit) where not exists(select from public.inventory_items i where i.site_id=site and lower(i.name)=lower(v.label))
  on conflict(site_id,sku) do nothing;
  get diagnostics changed=row_count;
  result:=jsonb_build_object('created',changed);
 elsif cmd='asset' then
  if not exists(select from public.inventory_items where site_id=site and active and id=(_spec->>'item')::uuid) or
     (select token from cafe1_inbound.storage_assets where item_id=(_spec->>'item')::uuid) is distinct from (_spec->>'previous')::uuid then raise exception 'Refresh the storage assignment'; end if;
  if _spec->>'token' is null then
   delete from cafe1_inbound.storage_assets where item_id=(_spec->>'item')::uuid;
  else
   insert into cafe1_inbound.storage_assets(item_id,token) values((_spec->>'item')::uuid,(_spec->>'token')::uuid) on conflict(item_id) do update set token=excluded.token;
  end if;
  result:=jsonb_build_object('name',(select name from public.inventory_items where id=(_spec->>'item')::uuid));
 elsif cmd='review' then
  if _spec->>'decision' is null or _spec->>'decision' not in ('tablet','duplicate','cancelled') then raise exception 'Choose a review outcome'; end if;
  update cafe1_inbound.receipts set processed_at=now() where location_id=_spec->>'location' and event_id=_spec->>'event' and external_order=_spec->>'order' and processed_at is null and review_summary is not null;
  if not found then raise exception 'Receipt changed or incomplete'; end if;
  result:=jsonb_build_object('name',(_spec->>'order')||' · '||(_spec->>'decision'));
 elsif cmd='pack' then
  stock:=array[(_spec->>'set')::uuid,(_spec->>'cup')::uuid,(_spec->>'lid')::uuid];
  drinks:=array(select value::uuid from jsonb_array_elements_text(_spec->'hot'));
  if cardinality(drinks)=0 or (select count(*) from public.menu_items where id=any(drinks) and active and site_id=site and is_beverage)<>cardinality(drinks)
  or (select count(*) from public.inventory_items i where id=any(stock) and active and site_id=site and unit='each' and cost_per_unit_cents>0 and quantity_on_hand>0 and not exists(select from public.recipe_components where inventory_item_id=i.id))<>3
  then raise exception 'Check drinks, recipe conflicts, costs and stock'; end if;
  if (select coalesce(jsonb_object_agg(kind,item_id),'{}'::jsonb) from cafe1_inbound.packaging where site_id=site) is distinct from _spec->'previous'
  or (select coalesce(jsonb_agg(h.menu_id order by h.menu_id),'[]'::jsonb) from cafe1_inbound.hot_drinks h join public.menu_items m on h.menu_id=m.id where m.site_id=site) is distinct from _spec->'previousHot'
  then raise exception 'Packaging changed. Refresh before saving'; end if;
  delete from cafe1_inbound.packaging where site_id=site;
  delete from cafe1_inbound.hot_drinks where menu_id in (select id from public.menu_items where site_id=site);
  insert into cafe1_inbound.packaging(site_id,kind,item_id) values(site,'set',stock[1]),(site,'cup',stock[2]),(site,'lid',stock[3]);
  insert into cafe1_inbound.hot_drinks(menu_id) select unnest(drinks);
  result:=_spec;
 else raise exception 'Unknown setup action'; end if;
 insert into cafe1_inbound.setup_log(actor,action,details) values(_actor,cmd,_spec||result);
 return result;
end $$;
revoke all on function public.cafe1_setup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.cafe1_setup(uuid,jsonb) to service_role;
