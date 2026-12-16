import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { checkThrottle, recordAttempt, requestIdentity } from "./rate-limit.server";
import { callOperationsRpc } from "./ops-rpc";

export async function juryReader(code: string) {
  const identity = requestIdentity();
  const gate = await checkThrottle("voucher", identity);
  if (!gate.allowed) throw Error(gate.message);
  const result = await callOperationsRpc<Array<{ ok: boolean }>>(db, "cafe1_verify_juror_id", {
    _code: code,
  });
  const accepted = result[0]?.ok === true;
  await recordAttempt("voucher", identity, accepted);
  if (!accepted) throw Error("Please check your Juror ID.");
  return db;
}
export async function juryCatalogue(code: string) {
  const client = await juryReader(code);
  const { data: items, error } = await client
    .from("menu_items")
    .select("id,category_id,name,description,price_cents,image_url,is_veg,juror_menu,allergens")
    .eq("site_id", "cafe1000-0000-4000-8000-000000000001")
    .eq("active", true)
    .eq("juror_menu", true)
    .order("sort_order");
  if (error) throw Error("Please try opening the jury menu again.");
  const fields =
    "id,item_id,category_id,name,description,price_cents,is_veg,group_name,group_type,required,min_selections,max_selections,is_exclusive,sort_order" as const;
  const categories = [...new Set(items.flatMap((i) => (i.category_id ? [i.category_id] : [])))];
  const [byItem, byCategory] = await Promise.all([
    items.length
      ? client
          .from("menu_modifiers")
          .select(fields)
          .eq("active", true)
          .in(
            "item_id",
            items.map((i) => i.id),
          )
          .order("sort_order")
      : { data: [], error: null },
    categories.length
      ? client
          .from("menu_modifiers")
          .select(fields)
          .eq("active", true)
          .is("item_id", null)
          .in("category_id", categories)
          .order("sort_order")
      : { data: [], error: null },
  ]);
  if (!byItem.data || !byCategory.data) throw Error("Unable to load meal choices.");
  return { items, mods: [...byItem.data, ...byCategory.data] };
}
