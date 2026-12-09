-- Site-specific, additive modifier pricing for the explicitly approved Breakfast Special.
-- A customer who makes no selection receives the existing included fried egg.
-- Keep existing item IDs, base prices, juror eligibility and order history.
WITH target AS (
  SELECT item.id
  FROM public.menu_items item
  JOIN public.menu_categories cat ON cat.id = item.category_id AND cat.site_id = item.site_id
  JOIN public.sites site ON site.id = item.site_id
  WHERE site.code = 'STALBANS'
    AND lower(btrim(cat.name)) = 'breakfast'
    AND lower(btrim(item.name)) = 'breakfast special'
), choices(name, price, ord) AS (
  VALUES ('Fried egg (included)', 0, 10), ('Scrambled egg', 100, 20), ('Omelette', 100, 30)
)
UPDATE public.menu_modifiers mod
SET price_cents = choices.price, active = true, sort_order = choices.ord,
    group_type = 'single', required = false, min_selections = 0,
    max_selections = 1, is_exclusive = false, is_veg = true
FROM target CROSS JOIN choices
WHERE mod.item_id = target.id
  AND lower(btrim(mod.group_name)) = 'egg preparation'
  AND lower(btrim(mod.name)) = lower(choices.name);

WITH target AS (
  SELECT item.id
  FROM public.menu_items item
  JOIN public.menu_categories cat ON cat.id = item.category_id AND cat.site_id = item.site_id
  JOIN public.sites site ON site.id = item.site_id
  WHERE site.code = 'STALBANS'
    AND lower(btrim(cat.name)) = 'breakfast'
    AND lower(btrim(item.name)) = 'breakfast special'
), choices(name, price, ord) AS (
  VALUES ('Fried egg (included)', 0, 10), ('Scrambled egg', 100, 20), ('Omelette', 100, 30)
)
INSERT INTO public.menu_modifiers (
  item_id, name, price_cents, sort_order, active, group_name, group_type,
  required, min_selections, max_selections, is_exclusive, is_veg
)
SELECT target.id, choices.name, choices.price, choices.ord, true, 'Egg preparation',
       'single', false, 0, 1, false, true
FROM target CROSS JOIN choices
WHERE NOT EXISTS (
  SELECT 1 FROM public.menu_modifiers mod
  WHERE mod.item_id = target.id
    AND lower(btrim(mod.group_name)) = 'egg preparation'
    AND lower(btrim(mod.name)) = lower(choices.name)
);
