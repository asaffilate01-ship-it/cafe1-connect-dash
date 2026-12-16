import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callOperationsRpc } from "./ops-rpc";
import { type Setup, change, integrations } from "./site-setup";
const site = "cafe1000-0000-4000-8000-000000000001";
export const loadSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw Error("Manager access required");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const [menu, stock, orders, settings, config] = await Promise.all([
      db
        .from("menu_items")
        .select(
          "id,name,price_cents,juror_menu,active,allergens,is_beverage,updated_at,description,category_id",
        )
        .eq("site_id", site)
        .order("name"),
      db
        .from("inventory_items")
        .select("id,sku,name,unit,quantity_on_hand,cost_per_unit_cents,reorder_level")
        .eq("site_id", site)
        .eq("active", true)
        .order("name"),
      db
        .from("orders")
        .select("id", { head: true, count: "exact" })
        .eq("site_id", site)
        .in("status", ["paid", "preparing", "ready"]),
      db.from("business_settings").select("accepting_orders").eq("site_id", site).single(),
      callOperationsRpc<Setup>(db, "cafe1_setup", {
        _actor: context.userId,
        _spec: { action: "status" },
      }).catch(() => null),
    ]);
    if (!menu.data || !stock.data || orders.error || !settings.data)
      throw Error("Unable to load current site data.");
    return {
      items: menu.data,
      stock: stock.data,
      tickets: orders.count,
      accepting: settings.data.accepting_orders,
      config,
      providers: integrations(process.env).map(([name, configured]) => ({ name, configured })),
    };
  });
export const applySetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => change.parse(d))
  .handler(async ({ context, data }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw Error("Manager access required");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    return callOperationsRpc<{ created?: number; id?: string }>(db, "cafe1_setup", {
      _actor: context.userId,
      _spec: data,
    });
  });
