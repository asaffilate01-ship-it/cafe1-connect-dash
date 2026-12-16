import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { cafeRangeFor } from "./cafe-ranges";
import { menuCommand, menuText } from "./chat-menu";
import { serviceWindow } from "./st-albans";
import { computeStoreStatus } from "./business";
const site = "cafe1000-0000-4000-8000-000000000001";
export async function chatMenu(channel: "cafe1" | "mealdeck", text: string) {
  const cmd = menuCommand(text);
  if (!cmd || (channel === "mealdeck" && cmd.mode.startsWith("dine"))) return null;
  if (
    !serviceWindow(new Date()) ||
    (channel === "mealdeck" &&
      (process.env.MEALDECK_STA_ENABLED !== "true" ||
        (process.env.ST_ALBANS_KITCHEN_KEY?.length ?? 0) < 32))
  )
    return "Ordering is closed. Planned hours from 4 January 2027 are Monday to Friday, 9am to 4pm, excluding bank holidays.";
  const [settings, hours, categories, items, mods] = await Promise.all([
    db.from("business_settings").select("*").eq("site_id", site).single(),
    db.from("business_hours").select("*"),
    db.from("menu_categories").select("id,name").eq("site_id", site).eq("active", true),
    db
      .from("menu_items")
      .select("id,name,category_id,price_cents")
      .eq("site_id", site)
      .eq("active", true)
      .eq("juror_menu", false)
      .gt("price_cents", 0)
      .order("sort_order")
      .order("id"),
    db
      .from("menu_modifiers")
      .select("name,price_cents,item_id,category_id")
      .eq("active", true)
      .order("sort_order"),
  ]);
  const s = settings.data;
  if (
    !s?.accepting_orders ||
    !hours.data?.length ||
    !computeStoreStatus(hours.data, s).open ||
    !categories.data ||
    !items.data ||
    !mods.data
  )
    return "The kitchen cannot confirm its menu right now. Please try again later.";
  const names = new Map(categories.data.map((c) => [c.id, c.name])),
    options = mods.data;
  return menuText(channel, text, {
    minimum: s.min_order_cents,
    delivery: s.delivery_fee_cents,
    free: s.free_delivery_threshold_cents,
    items: items.data.flatMap((i) => {
      const cat = i.category_id && names.get(i.category_id);
      return cat
        ? [
            {
              brand: cafeRangeFor(cat, i.name),
              name: i.name,
              price: i.price_cents,
              options: options.filter(
                (m) => m.item_id === i.id || (!m.item_id && m.category_id === i.category_id),
              ),
            },
          ]
        : [];
    }),
  });
}
