import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callOperationsRpc } from "./ops-rpc";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { validateModifierSelection, type ModifierRule } from "./modifier-rules";

const CounterLineSchema = z.object({
  menu_item_id: z.string().uuid(),
  qty: z.number().int().min(1).max(50),
  notes: z.string().max(200).optional(),
  modifier_ids: z.array(z.string().uuid()).max(20).optional(),
});

const CounterBasketSchema = z.object({
  idempotency_key: z.string().uuid(),
  shift_id: z.string().uuid(),
  customer_name: z.string().min(1).max(100),
  type: z.enum(["dine_in", "collection"]),
  table_number: z.string().max(20).optional(),
  pos_terminal: z.enum(["jury", "judge", "public"]),
  voucher_code: z.string().min(1).max(40).optional(),
  voucher_pin: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  items: z.array(CounterLineSchema).min(1).max(60),
  /** Ad-hoc discount keyed in at the till; always audited with a reason. */
  manual_discount_type: z.enum(["percent", "fixed_amount"]).optional(),
  manual_discount_value: z.number().int().min(1).max(100_000).optional(),
  manual_discount_reason: z.string().min(3).max(120).optional(),
});

type CounterBasket = z.infer<typeof CounterBasketSchema>;
type CounterOrderResult = {
  order_id: string;
  order_number: number;
  total_cents: number;
  subtotal_cents: number;
  voucher_cents: number;
  voucher_code: string | null;
  juror_discount_cents: number;
  payment_status: string;
};

type CounterMenuRow = { id: string; category_id: string | null; active: boolean };
type CounterModifierRow = ModifierRule & {
  category_id: string | null;
  item_id: string | null;
};

async function validateCounterModifierRules(
  supabase: SupabaseClient<Database>,
  data: Pick<CounterBasket, "items">,
) {
  const itemIds = [...new Set(data.items.map((item) => item.menu_item_id))];
  const { data: menu, error: menuError } = await supabase
    .from("menu_items")
    .select("id,category_id,active")
    .in("id", itemIds);
  if (menuError) throw new Error(menuError.message);
  const menuRows = (menu ?? []) as CounterMenuRow[];
  const categories = [...new Set(menuRows.map((item) => item.category_id).filter(Boolean))] as string[];
  const [byItem, byCategory] = await Promise.all([
    supabase
      .from("menu_modifiers")
      .select("id,name,category_id,item_id,group_name,group_type,required,min_selections,max_selections,is_exclusive")
      .eq("active", true)
      .in("item_id", itemIds),
    categories.length
      ? supabase
          .from("menu_modifiers")
          .select("id,name,category_id,item_id,group_name,group_type,required,min_selections,max_selections,is_exclusive")
          .eq("active", true)
          .in("category_id", categories)
          .is("item_id", null)
      : Promise.resolve({ data: [], error: null } as const),
  ]);
  if (byItem.error) throw new Error(byItem.error.message);
  if (byCategory.error) throw new Error(byCategory.error.message);
  const modifiers = [...(byItem.data ?? []), ...(byCategory.data ?? [])] as CounterModifierRow[];

  for (const line of data.items) {
    const menuItem = menuRows.find((item) => item.id === line.menu_item_id);
    if (!menuItem?.active) throw new Error("An item is unavailable");
    const selected = line.modifier_ids ?? [];
    if (new Set(selected).size !== selected.length) {
      throw new Error("The same add-on cannot be selected twice");
    }
    const applicable = modifiers.filter(
      (modifier) =>
        modifier.item_id === line.menu_item_id ||
        (!modifier.item_id && modifier.category_id === menuItem.category_id),
    );
    const applicableIds = new Set(applicable.map((modifier) => modifier.id));
    if (selected.some((id) => !applicableIds.has(id))) {
      throw new Error("An add-on is unavailable for this item");
    }
    const errors = validateModifierSelection(applicable, selected);
    if (errors.length) throw new Error(errors[0]);
  }
}

function rpcArgs(
  data: CounterBasket,
  paymentMode: "reader" | "cash" | "manual",
  manualCardReference = "",
) {
  return {
    _idempotency_key: data.idempotency_key,
    _shift_id: data.shift_id,
    _customer_name: data.customer_name,
    _order_type: data.type,
    _table_number: data.table_number ?? "",
    _terminal: data.pos_terminal,
    _voucher_code: data.voucher_code ?? "",
    _voucher_pin: data.voucher_pin ?? "",
    _payment_mode: paymentMode,
    _manual_card_reference: manualCardReference,
    _items: data.items,
    _manual_discount_type: data.manual_discount_type ?? null,
    _manual_discount_value: data.manual_discount_value ?? 0,
    _manual_discount_reason: data.manual_discount_reason ?? null,
  };
}

function firstResult<T>(rows: T[] | null, message: string): T {
  const row = rows?.[0];
  if (!row) throw new Error(message);
  return row;
}

/**
 * Marks a counter order as being wanted for a later time so the kitchen
 * display shows it as a pre-order instead of starting it straight away.
 */
export const setCounterOrderSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        scheduled_for: z.string().datetime().nullable(),
      })
      .parse(input),
  )
  .handler(({ data, context }) =>
    callOperationsRpc<{ id: string; scheduled_for: string | null }>(
      context.supabase,
      "set_counter_order_schedule",
      { _order_id: data.order_id, _scheduled_for: data.scheduled_for },
    ),
  );

/**
 * Reserves a counter order, including any juror allowance, before a reader is
 * charged. The database calculates all prices and inserts the order/items in a
 * single transaction. It remains hidden from the KDS until payment is verified.
 */
export const prepareCounterOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => CounterBasketSchema.parse(input))
  .handler(async ({ data, context }) => {
    await validateCounterModifierRules(context.supabase, data);
    const rows = await callOperationsRpc<CounterOrderResult[]>(
      context.supabase,
      "prepare_counter_order_secure",
      rpcArgs(data, "reader"),
    );
    return firstResult(rows, "Could not prepare that counter order");
  });

/**
 * Settles cash sales transactionally. A manual external-terminal card sale is
 * intentionally manager-only and requires its receipt reference.
 */
export const createCounterOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    CounterBasketSchema.extend({
      payment_method: z.enum(["cash", "card"]),
      manual_card_reference: z.string().min(4).max(120).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    if (data.payment_method === "card" && !data.manual_card_reference) {
      throw new Error("A card terminal receipt reference is required");
    }
    if (data.payment_method === "card") {
      const { requireManagerMfa } = await import("./elevated-auth.server");
      requireManagerMfa(context.claims);
    }
    await validateCounterModifierRules(context.supabase, data);
    const rows = await callOperationsRpc<CounterOrderResult[]>(
      context.supabase,
      "prepare_counter_order_secure",
      rpcArgs(
        data,
        data.payment_method === "cash" ? "cash" : "manual",
        data.manual_card_reference ?? "",
      ),
    );
    return firstResult(rows, "Could not settle that counter order");
  });

/** Finalizes a previously prepared reader order using a verified attempt. */
export const finalizeCounterCardPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        payment_attempt_id: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: order, error } = await context.supabase.rpc("finalize_counter_card", {
      _order_id: data.order_id,
      _payment_attempt_id: data.payment_attempt_id,
    });
    if (error) throw new Error(error.message);
    if (!order) throw new Error("Could not finalize that card payment");
    return {
      order_id: order.id,
      order_number: order.order_number,
      total_cents: order.total_cents,
      subtotal_cents: order.subtotal_cents,
      voucher_cents: order.voucher_cents,
      voucher_code: null as string | null,
      juror_discount_cents: order.juror_discount_cents,
    };
  });

/** Releases a prepared order and voucher hold after a cancelled reader flow. */
export const cancelCounterOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ order_id: z.string().uuid(), reason: z.string().min(3).max(200) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: unsettled } = await supabaseAdmin
      .from("payment_attempts")
      .select("id, status")
      .eq("order_id", data.order_id)
      .in("status", ["pending", "paid", "used"])
      .limit(1);
    if (unsettled?.length) {
      throw new Error(
        "Payment is still pending verification. Do not recreate or re-charge this order.",
      );
    }
    const { data: cancelled, error } = await context.supabase.rpc("cancel_counter_order", {
      _order_id: data.order_id,
      _reason: data.reason,
    });
    if (error) throw new Error(error.message);
    return { ok: cancelled };
  });

const handoverSummary = z.object({
  voucher: z.number().int().nonnegative(),
  discount: z.number().int().nonnegative(),
  excess: z.number().int().nonnegative(),
});
export type HandoverSummary = z.infer<typeof handoverSummary> & { saved?: boolean };

export const juryHandover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({
    shift: z.string().uuid(),
    code: z.string().trim().min(3).max(40),
    court: z.number().int().min(1).max(999),
    receipt: z.string().trim().regex(/^[a-z0-9-]{6,40}$/i),
    verified: z.literal(true),
    room: z.string().max(60),
    items: z.array(CounterLineSchema).min(1).max(60),
    subtotal: z.number().int().positive(),
    policy: z.enum(["later", "before_release", "saved_card"]).optional(),
    confirm: handoverSummary.optional(),
  }).strict().parse(input))
  .handler(async ({ data, context }) => {
    const { requireTabOperator } = await import("./tab-authorization.server");
    await requireTabOperator(context);
    const { serviceWindow } = await import("./st-albans");
    if (!serviceWindow(new Date())) throw Error("Use the handover during court service hours.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: shop, error } = await supabaseAdmin.from("business_settings")
      .select("accepting_orders").eq("site_id", "cafe1000-0000-4000-8000-000000000001").single();
    if (error || !shop?.accepting_orders) throw Error("The kitchen is not taking orders.");
    const card_enabled=process.env.CAFE1_JURY_SAVED_CARD_ENABLED==="true" && !!process.env.SUMUP_MERCHANT_CODE && !!process.env.SUMUP_API_KEY;
    if (data.policy === "saved_card" && !card_enabled) throw Error("No verified payment mandate. Choose another method.");
    const { checkThrottle, recordAttempt } = await import("./rate-limit.server");
    const identity = "handover:" + context.userId;
    const gate = await checkThrottle("voucher", identity);
    if (!gate.allowed) throw Error(gate.message);
    await validateCounterModifierRules(context.supabase, data);
    try {
      const {card,...summary} = await callOperationsRpc<HandoverSummary & {order_number?: number; policy?: string;card?:import("./jury-card.server").CardApproval}>(
        supabaseAdmin, "cafe1_jury_handover", { _actor: context.userId, _shift: data.shift, _request: {...data,card_enabled} });
      if(card && summary.policy==="saved_card"){
        try {
          const {settleApprovedCard}=await import("./jury-card.server");
          const paid=await settleApprovedCard(card,summary.excess,async (id,transaction)=>{
            const patch=transaction ? {payment_status:"paid" as const,status:"preparing" as const,sumup_transaction_id:transaction}:{sumup_checkout_id:id};
            let q=supabaseAdmin.from("orders").update(patch).eq("id",card.order).eq("status","pending_payment")
              .eq("payment_status","pending").eq("sumup_reference","JURY-"+card.order).eq("total_cents",summary.excess);
            q=transaction ? q.eq("sumup_checkout_id",id):q.is("sumup_checkout_id",null);
            const {data:updated,error}=await q.select("id").maybeSingle();
            return !error && !!updated;
          });
          if(paid)summary.policy="card_paid";
        } catch { /* Never expose provider responses or repeat an uncertain charge. */ }
      }
      await recordAttempt("voucher", identity, true);
      return summary;
    } catch (error) {
      await recordAttempt("voucher", identity, false);
      throw error;
    }
  });
