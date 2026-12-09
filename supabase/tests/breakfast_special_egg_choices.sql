begin;
select plan(2);
select ok(
  exists (
    select 1
    from public.menu_items item
    join public.menu_categories cat on cat.id = item.category_id
    join public.sites site on site.id = item.site_id
    where site.code = 'STALBANS' and cat.name = 'Breakfast' and item.name = 'Breakfast Special'
  ),
  'St Albans Breakfast Special retains its canonical menu item'
);
select ok(
  exists (
    select 1 from public.menu_items item
    join public.menu_categories cat on cat.id = item.category_id
    join public.sites site on site.id = item.site_id
    join public.menu_modifiers mod on mod.item_id = item.id
    where site.code = 'STALBANS' and cat.name = 'Breakfast' and item.name = 'Breakfast Special'
      and mod.group_name = 'Egg preparation' and mod.active
      and mod.group_type = 'single' and mod.min_selections = 0 and mod.max_selections = 1
    group by item.id
    having count(*) filter (where mod.name = 'Fried egg (included)' and mod.price_cents = 0) = 1
      and count(*) filter (where mod.name = 'Scrambled egg' and mod.price_cents = 100) = 1
      and count(*) filter (where mod.name = 'Omelette' and mod.price_cents = 100) = 1
      and count(*) = 3
  ),
  'Fried egg is included; either alternative costs 100p, with single-choice semantics'
);
select * from finish();
rollback;
