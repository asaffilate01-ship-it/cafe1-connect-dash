import {pages} from "@/lib/access-pages";
import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { validEntry } from "./st-albans-entry.server";
import { serviceWindow } from "./st-albans";
import { menu, operation, receipt } from "./st-albans-contract";
import { cafeRangeFor } from "./cafe-ranges";
import { computeStoreStatus } from "./business";
const site = "cafe1000-0000-4000-8000-000000000001";
async function catalogue() {
  const [settings, hours, categories, items, options] = await Promise.all([
    db.from("business_settings").select("*").eq("site_id", site).single(),
    db.from("business_hours").select("*"),
    db.from("menu_categories").select("id,name").eq("active", true),
    db
      .from("menu_items")
      .select("id,category_id,name,price_cents,description,allergens")
      .eq("site_id", site)
      .eq("active", true)
      .eq("juror_menu", false)
      .gt("price_cents", 0)
      .order("sort_order"),
    pages((a,b)=>    db
      .from("menu_modifiers")
      .select(
        "id,item_id,category_id,name,price_cents,group_name,group_type,required,min_selections,max_selections,is_exclusive",
      )
      .eq("active", true)
      .order("sort_order").order("id").range(a,b)),
  ]);
  const s = settings.data;
  if (
    !s?.accepting_orders ||
    !hours.data?.length ||
    !categories.data ||
    !items.data ||
    !options.data ||
    !computeStoreStatus(hours.data as never, s as never).open
  )
    throw Error("Unavailable");
  const mods = options.data;
  const names = new Map(categories.data.map((c) => [c.id, c.name]));
  return menu.parse({
    minimum: s.min_order_cents,
    delivery: s.delivery_fee_cents,
    free: s.free_delivery_threshold_cents,
    items: items.data.flatMap((i) => {
      const category = i.category_id && names.get(i.category_id);
      if (!category) return [];
      const range = cafeRangeFor(category, i.name);
      if (range === "classics" || (range==="taconelle" && process.env.MEALDECK_STA_TACONELLE!=="true")) return [];
      return [
        {
          id: i.id,
          name: i.name,
          description: i.description ?? "",
          price: i.price_cents,
          brand:
            range === "tarvo"
              ? "tavo-chicken"
              : range === "rise-n-griddle"
                ? "rise-and-griddle"
                : range,
          allergens: i.allergens ?? [],
          options: mods.filter(
            (m) =>
              m.item_id === i.id ||
              (!m.item_id && m.category_id === i.category_id),
          ),
        },
      ];
    }),
  });
}
export async function kitchen(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const reject = (status: number) => new Response(null, { status, headers });
  if (process.env.MEALDECK_STA_ENABLED !== "true") return reject(503);
  if (!request.body || !request.headers.has("x-sta-signature"))
    return reject(401);
  const reader = request.body.getReader(),
    parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > 64000) {
      await reader.cancel();
      return reject(413);
    }
    parts.push(value);
  }
  const raw = Buffer.concat(parts).toString("utf8");
  if (
    !validEntry(
      raw,
      request.headers.get("x-sta-time") ?? "",
      request.headers.get("x-sta-signature") ?? "",
      process.env.ST_ALBANS_KITCHEN_KEY ?? "",
    )
  )
    return reject(401);
  try {
    const input = operation.parse(JSON.parse(raw));
    if (input.action === "status") {
      const { hashTrackingToken } = await import("./order-access.server");
      const find = () =>
        db
          .from("orders")
          .select("status,payment_status")
          .eq("id", input.order_id)
          .eq("site_id", site)
          .eq("source", "mealdeck")
          .eq("tracking_token_hash", hashTrackingToken(input.tracking_token))
          .single();
      let order = (await find()).data;
      if (!order) return reject(404);
      if (
        order.payment_status === "pending" &&
        order.status === "pending_payment"
      ) {
        const { confirmPayment } = await import("./payments.functions");
        await confirmPayment({
          data: {
            order_id: input.order_id,
            tracking_token: input.tracking_token,
          },
        });
        order = (await find()).data;
      }
      if (!order) return reject(409);
      return Response.json(
        { paid: order.payment_status === "paid", status: order.status },
        { headers },
      );
    }
    if (!serviceWindow(new Date())) return reject(409);
    const listing = await catalogue();
    if (input.action === "menu") return Response.json(listing, { headers });
    if (
      input.type === "delivery" &&
      (!input.address_line1 || !input.city || !input.postcode)
    )
      return reject(422);
    if (
      input.items.some(
        (line) => !listing.items.some((i) => i.id === line.menu_item_id),
      )
    )
      return reject(409);
    const previous = await db
      .from("orders")
      .select("id")
      .eq("idempotency_key", input.attempt)
      .maybeSingle();
    if (previous.error || previous.data) return reject(409);
    const { submitOrder } = await import("./orders.functions");
    const result = await submitOrder(input, {
      attempt: input.attempt,
      expected: input.expected,
    });
    return Response.json(
      receipt.parse({
        order_id: result.order_id,
        number: String(result.order_number),
        checkout_id: result.checkout_id,
        tracking_token: result.tracking_token,
        total: result.total_cents,
      }),
      { headers },
    );
  } catch {
    return reject(409);
  }
}
