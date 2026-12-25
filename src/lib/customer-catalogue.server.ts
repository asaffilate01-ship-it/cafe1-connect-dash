import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { sectionFor, sections, sectionIds } from "./menu-sections";
import { cafeRangeFor } from "./cafe-ranges";
import { publicDish, ST_ALBANS_SITE } from "./public-dish";
export async function customerCatalogue() {
  const [cats, items] = await Promise.all([
    db
      .from("menu_categories")
      .select("id,name")
      .eq("site_id", ST_ALBANS_SITE)
      .eq("active", true),
    db
      .from("menu_items")
      .select("id,name,category_id,description,price_cents")
      .eq("site_id", ST_ALBANS_SITE)
      .eq("active", true)
      .eq("juror_menu", false)
      .gt("price_cents", 0)
      .order("sort_order"),
  ]);
  if (!items.data || !cats.data) return new Response(null, { status: 503 });
  const names = new Map(cats.data.map((c) => [c.id, c.name]));
  const rows = items.data.flatMap((i) => {
    const name = publicDish(i.name),
      cat = i.category_id && names.get(i.category_id);
    if (!cat || !name) return [];
    const range = cafeRangeFor(cat, name);
    const section = sectionFor(cat,name);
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
      },
    ];
  });
  return Response.json(
    {
      items: rows.sort(
        (a, b) =>
          sectionIds.indexOf(a.section) - sectionIds.indexOf(b.section),
      ),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
