import { dishArt } from "./dish-art";
import { pages } from "./access-pages";
import { startingPrice } from "./menu-budget";
import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { sectionFor, sections, sectionIds } from "./menu-sections";
import { cafeRangeFor } from "./cafe-ranges";
import { publicDish, ST_ALBANS_SITE } from "./public-dish";
export async function customerCatalogue() {
  const [cats, items, options] = await Promise.all([
    db.from("menu_categories").select("id,name").eq("site_id", ST_ALBANS_SITE).eq("active", true),
    db
      .from("menu_items")
      .select("id,name,category_id,description,price_cents,allergens,image_url")
      .eq("site_id", ST_ALBANS_SITE)
      .eq("active", true)
      .eq("juror_menu", false)
      .gt("price_cents", 0)
      .order("sort_order"),
    pages((first, last) =>
      db
        .from("menu_modifiers")
        .select(
          "id,item_id,category_id,name,group_name,group_type,price_cents,required,min_selections,max_selections,is_exclusive",
        )
        .eq("active", true)
        .order("sort_order")
        .order("id")
        .range(first, last),
    ),
  ]);
  if (!items.data || !cats.data || !options.data) return new Response(null, { status: 503 });
  const mods = options.data;
  const names = new Map(cats.data.map((c) => [c.id, c.name]));
  const rows = items.data.flatMap((i) => {
    const name = publicDish(i.name),
      cat = i.category_id && names.get(i.category_id);
    if (!cat || !name) return [];
    const range = cafeRangeFor(cat, name);
    const section = sectionFor(cat, name);
    return [
      {
        id: i.id,
        name,
        section,
        category: sections[section],
        description: i.description,
        range,
        brand: "Café 1",
        price: i.price_cents,
        allergens: i.allergens,
        image_url: i.image_url,
        art: dishArt(cat, name),
        starting_price: startingPrice(
          i.price_cents,
          mods.filter((m) => (m.item_id ? m.item_id === i.id : m.category_id === i.category_id)),
        ),
      },
    ];
  });
  return Response.json(
    {
      items: rows.sort((a, b) => sectionIds.indexOf(a.section) - sectionIds.indexOf(b.section)),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
