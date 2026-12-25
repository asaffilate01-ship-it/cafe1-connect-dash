import { supabase } from "@/integrations/supabase/client";
import { sectionFor } from "./menu-sections";
import { cafeRangeFor } from "./cafe-ranges";
import { pages } from "./access-pages";
import { publicDish, ST_ALBANS_SITE } from "./public-dish";

export async function loadPublicMenu() {
  const [cats, items, mods] = await Promise.all([
    supabase
      .from("menu_categories")
      .select("id,name,description,sort_order")
      .eq("site_id", ST_ALBANS_SITE)
      .eq("active", true)
      .order("sort_order"),
    supabase
      .from("menu_items")
      .select(
        "id,category_id,name,description,price_cents,image_url,is_veg,needs_cooking,juror_menu,group_label,allergens,dietary_tags,sort_order",
      )
      .eq("site_id", ST_ALBANS_SITE)
      .eq("active", true)
      .eq("juror_menu", false)
      .gt("price_cents", 0)
      .order("sort_order"),
    pages((a, b) =>
      supabase
        .from("menu_modifiers")
        .select(
          "id,item_id,category_id,name,description,price_cents,is_veg,group_name,group_type,required,min_selections,max_selections,is_exclusive,sort_order",
        )
        .eq("active", true)
        .order("sort_order")
        .order("id")
        .range(a, b),
    ),
  ]);
  const unavailable = !!(cats.error || items.error || mods.error);
  const activeCats = new Map((cats.data ?? []).map((c) => [c.id,c.name]));
  const publicItems = (unavailable ? [] : (items.data ?? [])).flatMap((i) => {
    const name = publicDish(i.name);
    const category = i.category_id && activeCats.get(i.category_id);
    return name &&
      !i.juror_menu &&
      i.price_cents > 0 &&
      i.category_id &&
      category
      ? [{ ...i, name, section:sectionFor(category,name), sourceCategory:category, kitchen:cafeRangeFor(category,name) }]
      : [];
  });
  const publicIds = new Set(publicItems.map((item) => item.id));
  const publicCategoryIds = new Set(
    publicItems.map((item) => item.category_id),
  );
  return {
    unavailable,
    cats: (cats.data ?? []).filter((category) =>
      publicCategoryIds.has(category.id),
    ),
    items: publicItems,
    mods: (mods.data ?? []).filter((modifier) =>
      modifier.item_id
        ? publicIds.has(modifier.item_id)
        : publicCategoryIds.has(modifier.category_id),
    ),
  };
}

export type PublicMenu = Awaited<ReturnType<typeof loadPublicMenu>>;
