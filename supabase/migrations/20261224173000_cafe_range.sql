-- No changes to existing orders or active menu. A manager explicitly stages once.
create table public.cafe1_range_import (
 revision text primary key, actor uuid not null, staged_at timestamptz not null default now()
);
alter table public.cafe1_range_import enable row level security;
revoke all on public.cafe1_range_import from public,anon,authenticated;
create function public.cafe1_stage_range(_items jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 site constant uuid:='cafe1000-0000-4000-8000-000000000001';
 dish jsonb; grp jsonb; opt jsonb; cid uuid; mid uuid; cats jsonb:='{}';
 brand text; seq int:=0; ishot boolean; beverage boolean;
begin
 if public.has_role(auth.uid(),'admin') is not true then raise exception 'Manager required'; end if;
 if jsonb_array_length(_items) is distinct from 53 or pg_column_size(_items)>150000 then raise exception 'Check range'; end if;
 insert into public.cafe1_range_import(revision,actor) values('classics-1',auth.uid()) on conflict do nothing;
 if not found then raise exception 'Range already staged. Edit the saved menu.'; end if;
 for dish in select value from jsonb_array_elements(_items) loop
  brand:=dish->>'brand';
  if nullif(trim(brand),'') is null or (dish->>'id')::int is distinct from seq or (dish->>'price')::int not between 1 and 9999 then raise exception 'Invalid dish'; end if;
  cid:=(cats->>brand)::uuid;
  if cid is null then
   insert into public.menu_categories(site_id,name,sort_order,active) values(site,brand,seq-100,false) returning id into cid;
   cats:=cats||jsonb_build_object(brand,cid);
  end if;
  beverage:=seq between 33 and 39 or dish->>'name' in ('Water','Monster Energy','Oasis','Soft drink can');
  ishot:=seq<33 and seq not in (5,6);
  insert into public.menu_items(site_id,category_id,name,description,price_cents,active,sort_order,needs_cooking,prep_type,station_code,is_beverage,juror_menu)
   values(site,cid,dish->>'name',dish->>'description',(dish->>'price')::integer,false,seq,ishot,
   case when ishot then 'hot' when seq>=46 then 'none' else 'prep' end,
   case when beverage then 'DRINKS' when ishot then 'HOT' when seq=6 then 'SANDWICH' else 'PASS' end,beverage,false) returning id into mid;
  seq:=seq+1;
  for grp in select value from jsonb_array_elements(dish->'groups') loop
   for opt in select value from jsonb_array_elements(grp->'a') loop
    insert into public.menu_modifiers(item_id,name,price_cents,group_name,group_type,required,min_selections,max_selections,sort_order,active)
    values(mid,opt->>0,(opt->>1)::int,grp->>'n',case when (grp->>'m')::bool then 'multi' else 'single' end,
      not (grp->>'m')::bool and not coalesce((grp->>'optional')::bool,false),
      case when (grp->>'m')::bool or coalesce((grp->>'optional')::bool,false) then 0 else 1 end,
      case when (grp->>'m')::bool then jsonb_array_length(grp->'a') else 1 end,
      (select count(*) from public.menu_modifiers where item_id=mid),true);
   end loop;
  end loop;
 end loop;
end $$;
revoke all on function public.cafe1_stage_range(jsonb) from public;
grant execute on function public.cafe1_stage_range(jsonb) to authenticated;

-- Only public purchases, with a minimum number of distinct paid orders.
create function public.cafe1_public_favourites() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(t.name order by t.n desc,t.name),'[]'::jsonb)
 from (select m.name,count(distinct o.id) n from public.orders o join public.order_items i on i.order_id=o.id
 join public.menu_items m on m.id=i.menu_item_id and m.site_id=o.site_id
 join public.menu_categories c on c.id=m.category_id and c.site_id=m.site_id
 where o.site_id='cafe1000-0000-4000-8000-000000000001' and o.source in ('web','website','mealdeck','counter','sumup_pos')
 and o.status in ('completed','delivered') and o.payment_status='paid' and o.total_cents>0 and o.refunded_cents=0
 and o.account_id is null and o.jury_room is null and o.court_location is null and o.voucher_holder_id is null
 and o.staff_member_id is null and o.staff_discount_cents=0 and o.voucher_cents=0 and o.juror_discount_cents=0
 and (o.pos_terminal='public' or (o.pos_terminal is null and o.source in ('web','website','mealdeck')))
 and o.created_at>=now()-interval '30 days' and o.created_at<=now() and m.active and c.active and not m.juror_menu
 and m.name not in ('Breakfast Special','Mega Breakfast')
 group by m.name having count(distinct o.id)>=10 order by n desc,m.name limit 4) t
$$;
revoke all on function public.cafe1_public_favourites() from public;
grant execute on function public.cafe1_public_favourites() to anon,authenticated;
