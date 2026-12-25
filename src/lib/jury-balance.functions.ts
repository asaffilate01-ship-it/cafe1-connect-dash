import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { callOperationsRpc } from "./ops-rpc";

export const jurorBalances = createServerFn({ method: "POST" })
  .validator((value: unknown) =>
    z
      .object({
        code: z.string().trim().min(3).max(40),
        pin: z.string().regex(/^\d{6}$/),
        pay: z
          .object({
            id: z.string().uuid(),
            amount: z.number().int().positive(),
          })
          .optional(),
      })
      .strict()
      .parse(value),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } =
      await import("@/integrations/supabase/client.server");
    const { checkThrottle, recordAttempt, requestIdentity } =
      await import("./rate-limit.server");
    const identity = requestIdentity();
    const gate = await checkThrottle("voucher", identity);
    if (!gate.allowed) throw Error(gate.message);
    const [holder] = await callOperationsRpc<
      { holder_id: string; status: string; valid_from: string }[]
    >(db, "verify_juror_voucher_credentials", {
      _code: data.code,
      _pin: data.pin,
    });
    const permitted =
      !!holder && ["ok", "non_sitting_day"].includes(holder.status);
    await recordAttempt("voucher", identity, permitted);
    if (!permitted) throw Error("Please check your Juror ID and private PIN.");
    const { data: rows, error } = await db
      .from("orders")
      .select(
        "id,order_number,total_cents,status,sumup_checkout_id,sumup_reference,jury_handovers!inner(for_date,policy)",
      )
      .eq("voucher_holder_id", holder.holder_id)
      .eq("payment_status", "pending")
      .gt("total_cents", 0)
      .not("status", "in", "(cancelled,refunded)")
      .gte("jury_handovers.for_date", holder.valid_from)
      .neq("jury_handovers.policy", "saved_card")
      .order("created_at", { ascending: false });
    if (error) throw Error("We couldn’t check your balance. Please try again.");
    const orders = rows as unknown as {
      id: string;
      order_number: number;
      total_cents: number;
      status: string;
      sumup_checkout_id: string | null;
      sumup_reference: string | null;
    }[];
    const enabled = process.env.CAFE1_JURY_CHECKOUT_ENABLED === "true";
    if (!data.pay)
      return {
        enabled,
        balances: orders.map((o) => ({
          id: o.id,
          number: o.order_number,
          amount: o.total_cents,
          held: o.status === "pending_payment",
        })),
        payment: null,
      };
    const order = orders.find((o) => o.id === data.pay?.id);
    if (!enabled || !order || order.total_cents !== data.pay.amount)
      throw Error("Check your current balance before paying.");
    const { randomBytes } = await import("node:crypto");
    const { hashTrackingToken } = await import("./order-access.server");
    const token = randomBytes(32).toString("base64url");
    const reference = "JURY-" + order.id;
    const retry =
      "This balance is being checked. Please refresh before attempting payment.";
    let checkoutId = order.sumup_checkout_id;
    if (!checkoutId) {
      // Reserve before contacting the provider. Unknown outcomes require reconciliation.
      const claim = await db
        .from("orders")
        .update({ sumup_reference: reference })
        .eq("id", order.id)
        .eq("payment_status", "pending")
        .eq("total_cents", order.total_cents)
        .is("sumup_reference", null)
        .is("sumup_checkout_id", null)
        .not("status", "in", "(cancelled,refunded)")
        .select("id")
        .maybeSingle();
      if (claim.error || !claim.data) throw Error(retry);
      const { createSumUpCheckout } = await import("./sumup.server");
      try {
        const checkout = await createSumUpCheckout({
          reference,
          amount_cents: order.total_cents,
          description: "Café 1 order " + order.order_number,
        });
        if (
          !checkout.id ||
          checkout.currency !== "GBP" ||
          checkout.checkout_reference !== reference ||
          Math.round(Number(checkout.amount) * 100) !== order.total_cents
        )
          throw Error(retry);
        checkoutId = checkout.id;
      } catch {
        throw Error(retry);
      }
    } else if (order.sumup_reference !== reference) throw Error(retry);
    const saved = await db
      .from("orders")
      .update({
        tracking_token_hash: hashTrackingToken(token),
        sumup_checkout_id: checkoutId,
      })
      .eq("id", order.id)
      .eq("payment_status", "pending")
      .eq("sumup_reference", reference)
      .not("status", "in", "(cancelled,refunded)")
      .select("id")
      .maybeSingle();
    if (saved.error || !saved.data) throw Error(retry);
    return { enabled, balances: [], payment: { id: order.id, token } };
  });
