import { serviceWindow } from "./st-albans";
import { allChecked } from "./line-checks";
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { validateModifierSelection, type ModifierRule } from "./modifier-rules";
import { statusAfterMarkPaid } from "./mark-paid";
import { isValueMealDeal } from "./cafe-ranges";
import { memberReduction, pricedUnits, quoteCheckoutPricing } from "./checkout-pricing";
import type { Reduction } from "./court-pricing";
import type { Json } from "@/integrations/supabase/types";

function createServerSupabase(bearer?: string) {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        if (bearer) h.set("Authorization", `Bearer ${bearer}`);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/** Default rate suggested when approving a member in the admin dashboard. */
export const LOYALTY_DISCOUNT_RATE = 0.1;
export const POINTS_PER_POUND = 1;

type OrderMenuRow = {
  id: string;
  name: string;
  price_cents: number;
  active: boolean;
  category_id: string | null;
  loyalty_drink: boolean;
  is_beverage: boolean;
  juror_menu: boolean;
};

type OrderModifierRow = ModifierRule & {
  price_cents: number;
  active: boolean;
  category_id: string | null;
  item_id: string | null;
};

const CartItemSchema = z.object({
  menu_item_id: z.string().uuid(),
  qty: z.number().int().min(1).max(50),
  notes: z.string().max(200).optional(),
  modifier_ids: z.array(z.string().uuid()).max(20).optional(),
});

const CreateOrderSchema = z.object({
  type: z.enum(["delivery", "collection", "dine_in"]),
  customer_name: z.string().min(1).max(100),
  customer_phone: z.string().max(30).optional().default(""),
  customer_email: z.string().email().optional().or(z.literal("")),
  company_name: z.string().max(120).optional(),
  address_line1: z.string().max(200).optional(),
  address_line2: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  postcode: z.string().max(20).optional(),
  delivery_notes: z.string().max(500).optional(),
  table_number: z.string().max(20).optional(),
  schedule_mode: z.enum(["asap", "scheduled"]).default("asap"),
  scheduled_for: z.string().datetime().optional(),
  items: z.array(CartItemSchema).min(1).max(50),
  account_code: z.string().min(3).max(40).optional(),
  promo_code: z.string().min(1).max(40).optional(),
  voucher_code: z.string().min(1).max(40).optional(),
  voucher_pin: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  jury_room: z.string().max(60).optional(),
  /** Jury Lounge orders: settle at the Café 1 counter instead of paying online. */
  pay_at_counter: z.boolean().optional().default(false),
  /** HMCTS Juror ID used to unlock the Jury Only menu (re-verified server side). */
  juror_id: z.string().trim().max(40).optional(),
  /** Court staff scheme: the internal delivery point (e.g. "CC Floor 1"). */
  court_location: z.string().max(80).optional(),
  /** Optional gratuity in pence, added on top of the payable amount. */
  tip_cents: z.number().int().min(0).max(20000).optional().default(0),
  /** Loyalty reward tier the customer chose to spend on this order. */
  points_to_redeem: z.number().int().min(0).max(1000).optional().default(0),
  /** Signed-in delivery customers can store the address for next time. */
  expected_total_cents: z.number().int().min(0).max(1_000_000).optional(),
  save_address: z.boolean().optional().default(false),
  address_label: z.string().trim().max(40).optional(),
});

const TIP_MAX_CENTS = 20000;

export const createOrder = createServerFn({ method: "POST" })
  .validator((d: unknown) => CreateOrderSchema.parse(d))
  .handler(({ data }) => submitOrder(data));

// MealDeck attribution can only be set by the authenticated kitchen route.
// The public server function accepts no channel or payment-state fields.
export const submitOrder = createServerOnlyFn(async function submitOrder(
  input: unknown,
  partner?: { attempt: string; expected: number },
) {
  const data = CreateOrderSchema.parse(input);
  // Optional auth: signed-in customers get discount + points.
  // Clear out any baskets left unpaid for more than 5 minutes first.
  try {
    const { purgeStaleUnpaidOrders } = await import("./order-cleanup.server");
    await purgeStaleUnpaidOrders();
  } catch (e) {
    console.error("[orders] unpaid purge failed", e);
  }
  const judgeHandle = data.account_code?.startsWith("J:") ? data.account_code : null;
  const authHeader =
    partner || judgeHandle ? "" : (getRequest()?.headers.get("authorization") ?? "");
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const validToken = token && token.split(".").length === 3 ? token : "";
  const supabase = createServerSupabase(validToken || undefined);
  let userId: string | null = null;
  let verifiedEmail: string | null = null;
  if (validToken) {
    const { data: u } = await supabase.auth.getUser(validToken);
    userId = u.user?.id ?? null;
    verifiedEmail = u.user?.email_confirmed_at
      ? (u.user.email?.trim().toLowerCase() ?? null)
      : null;
  }

  const serviceTime =
    data.schedule_mode === "scheduled" ? new Date(data.scheduled_for ?? "") : new Date();
  if (
    !Number.isFinite(serviceTime.getTime()) ||
    serviceTime.getTime() < Date.now() - 60000 ||
    !serviceWindow(serviceTime)
  )
    throw new Error(
      "Choose a weekday between 9am and 4pm from 4 January 2027, excluding bank holidays.",
    );
  const ids = data.items.map((i) => i.menu_item_id);
  const { data: menu, error: menuErr } = await supabase
    .from("menu_items")
    .select("id,name,price_cents,active,category_id,loyalty_drink,is_beverage,juror_menu")
    .in("id", ids);
  if (menuErr) throw new Error(menuErr.message);
  const menuRows = (menu ?? []) as OrderMenuRow[];
  if (menuRows.some((item) => item.juror_menu) && !data.juror_id) {
    throw new Error("Verify your Juror ID to order from the Jury Only menu.");
  }
  const categoryIds = [
    ...new Set(menuRows.map((item) => item.category_id).filter(Boolean)),
  ] as string[];
  const [itemModifiers, categoryModifiers] = await Promise.all([
    supabase
      .from("menu_modifiers")
      .select(
        "id,name,price_cents,active,category_id,item_id,group_name,group_type,required,min_selections,max_selections,is_exclusive",
      )
      .eq("active", true)
      .in("item_id", ids),
    categoryIds.length
      ? supabase
          .from("menu_modifiers")
          .select(
            "id,name,price_cents,active,category_id,item_id,group_name,group_type,required,min_selections,max_selections,is_exclusive",
          )
          .eq("active", true)
          .in("category_id", categoryIds)
          .is("item_id", null)
      : Promise.resolve({ data: [], error: null } as const),
  ]);
  if (itemModifiers.error) throw new Error(itemModifiers.error.message);
  if (categoryModifiers.error) throw new Error(categoryModifiers.error.message);
  const modRows = [
    ...(itemModifiers.data ?? []),
    ...(categoryModifiers.data ?? []),
  ] as OrderModifierRow[];
  const byId = new Map(menuRows.map((m) => [m.id, m]));
  const modById = new Map(modRows.map((m) => [m.id, m]));

  let subtotal = 0;
  const pricingItems: Parameters<typeof pricedUnits>[0] = [];
  const lines = data.items.map((i) => {
    const m = byId.get(i.menu_item_id);
    if (!m || !m.active) throw new Error(`Item unavailable`);
    const requestedIds = i.modifier_ids ?? [];
    if (new Set(requestedIds).size !== requestedIds.length) {
      throw new Error("The same add-on cannot be selected twice");
    }
    const applicable = modRows.filter(
      (mod) => mod.item_id === m.id || (!mod.item_id && mod.category_id === m.category_id),
    );
    const chosen = requestedIds.map((id) => {
      const mod = modById.get(id);
      if (
        !mod ||
        !mod.active ||
        !(mod.item_id === m.id || (!mod.item_id && mod.category_id === m.category_id))
      ) {
        throw new Error("An add-on you chose is no longer available");
      }
      return mod;
    });
    const modifierErrors = validateModifierSelection(applicable, requestedIds);
    if (modifierErrors.length) throw new Error(modifierErrors[0]);
    const unit = m.price_cents + chosen.reduce((s, mod) => s + mod.price_cents, 0);
    subtotal += unit * i.qty;
    pricingItems.push({
      id: m.id,
      qty: i.qty,
      unitCents: unit,
      baseCents: m.price_cents,
      beverage: m.is_beverage,
      loyaltyDrink: m.loyalty_drink,
      mealDeal: !m.is_beverage && isValueMealDeal(m.price_cents, applicable),
    });
    const noteParts = [...chosen.map((mod) => mod.name), ...(i.notes ? [i.notes] : [])];
    return {
      menu_item_id: m.id,
      name: m.name,
      qty: i.qty,
      unit_price_cents: unit,
      notes: noteParts.length ? noteParts.join(" · ") : null,
    };
  });

  // Load business settings + hours for pricing + open/closed enforcement.
  const [{ data: settings }, { data: hoursRows }] = await Promise.all([
    supabase.from("business_settings").select("*").limit(1).maybeSingle(),
    supabase.from("business_hours").select("*").order("day_of_week"),
  ]);

  if (settings && !settings.accepting_orders) {
    throw new Error(settings.closed_message || "Sorry, we're not accepting orders right now.");
  }
  if (settings && subtotal < (settings.min_order_cents ?? 0)) {
    const min = (settings.min_order_cents / 100).toFixed(2);
    throw new Error(`Minimum order is £${min}.`);
  }
  // Enforce opening hours for ASAP orders. Scheduled pre-orders may be allowed even if closed now.
  if (data.schedule_mode === "asap" && hoursRows && settings) {
    const { computeStoreStatus } = await import("./business");
    const status = computeStoreStatus(hoursRows as never, settings as never);
    if (!status.open && !settings.allow_preorder_when_closed) {
      throw new Error("We're closed right now. Please try a scheduled order.");
    }
  }

  const baseDeliveryFee = settings?.delivery_fee_cents ?? 299;

  // Approved court staff: scheme discount, free internal delivery, and
  // delivery to a court location instead of a street address.
  let staff_member_id: string | null = null;
  let staff_discount_percent = 0;
  if (userId && verifiedEmail) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: staffRow, error: staffError } = await supabaseAdmin
      .from("court_staff_members")
      .select("id,status,discount_percent,email")
      .eq("user_id", userId)
      .eq("status", "approved")
      .maybeSingle();
    if (staffError) throw new Error("Unable to verify court staff eligibility.");
    if (staffRow && staffRow.email.trim().toLowerCase() === verifiedEmail) {
      staff_member_id = staffRow.id;
      staff_discount_percent = Number(
        staffRow.discount_percent ?? settings?.court_staff_discount_percent ?? 10,
      );
    }
  }
  const courtStaffDelivery = !!staff_member_id && !!data.court_location;
  if (data.court_location) {
    if (!staff_member_id || data.type !== "delivery") {
      throw new Error(
        "Court delivery points are only available to approved court staff on delivery orders.",
      );
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: locations, error } = await supabaseAdmin
      .from("court_delivery_locations")
      .select("id")
      .eq("label", data.court_location)
      .eq("active", true)
      .limit(1);
    if (error || !locations?.length) throw new Error("Choose an active court delivery point.");
  }

  // An online juror order is fulfilled only in an approved Jury Lounge/Room.
  // An ID-only menu session can order and pay personally without claiming.
  const { approvedJuryRoom, isCourtDeliveryAddress, JUROR_DELIVERY_RULE_MESSAGE } =
    await import("./juror");
  const jurorOrder = !!(data.voucher_code || data.juror_id);
  if (jurorOrder && data.account_code)
    throw new Error("Juror voucher orders cannot be charged to another account tab.");
  const courtRoom = jurorOrder ? approvedJuryRoom(data.jury_room) : null;
  if (data.jury_room && !jurorOrder) {
    throw new Error("A verified Juror ID is required to select a jury room.");
  }
  if (jurorOrder) {
    if (
      data.voucher_code &&
      data.juror_id &&
      data.voucher_code.trim().toUpperCase() !== data.juror_id.trim().toUpperCase()
    ) {
      throw new Error("Your voucher must belong to the Juror ID used to open this menu.");
    }
    if (!courtRoom || data.type === "collection") {
      throw new Error(JUROR_DELIVERY_RULE_MESSAGE);
    }
    if (data.type === "delivery") {
      if (
        data.postcode &&
        data.postcode.replace(/\s/g, "").toUpperCase() !==
          courtRoom.venue.postcode.replace(/\s/g, "").toUpperCase()
      ) {
        throw new Error(JUROR_DELIVERY_RULE_MESSAGE);
      }
      if (
        data.address_line1 &&
        !isCourtDeliveryAddress(data.address_line1, courtRoom.venue.postcode)
      ) {
        throw new Error(JUROR_DELIVERY_RULE_MESSAGE);
      }
    }
  }
  if (data.juror_id) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { callOperationsRpc } = await import("./ops-rpc");
    const rows = await callOperationsRpc<Array<{ ok: boolean }>>(
      supabaseAdmin,
      "cafe1_verify_juror_id",
      { _code: data.juror_id },
    );
    if (!rows[0]?.ok) throw new Error("Juror ID must be verified before ordering.");
  }

  // Public delivery-only rules; approved internal court service has its own
  // location whitelist and does not require a residential postcode quote.
  if (data.type === "delivery" && settings && !courtStaffDelivery && !courtRoom) {
    const ds = settings as unknown as import("./delivery.server").DeliverySettings;
    const { isWithinDeliveryWindow, formatWindow, checkDeliveryArea } =
      await import("./delivery.server");
    const when =
      data.schedule_mode === "scheduled" && data.scheduled_for
        ? new Date(data.scheduled_for)
        : new Date();
    if (!isWithinDeliveryWindow(ds, when)) {
      throw new Error(
        `We deliver between ${formatWindow(ds)}. Please pick a delivery time in that window, or choose collection.`,
      );
    }
    const area = await checkDeliveryArea(data.postcode ?? "", ds);
    if (!area.ok) throw new Error(area.reason);
  }

  const freeThreshold = settings?.free_delivery_threshold_cents ?? null;
  let delivery_fee =
    data.type === "delivery"
      ? freeThreshold && subtotal >= freeThreshold
        ? 0
        : baseDeliveryFee
      : 0;
  if (courtStaffDelivery || courtRoom) delivery_fee = 0;
  const scheme = data.account_code ? "tab" : jurorOrder ? "juror" : "public";
  if (scheme !== "public" && (data.promo_code || data.points_to_redeem)) {
    throw new Error("Court voucher and tab orders cannot combine retail rewards.");
  }
  if (data.promo_code && data.points_to_redeem)
    throw new Error("Choose either a promo or a points reward.");
  const priced = pricedUnits(pricingItems);
  const { supabaseAdmin: pricingAdmin } = await import("@/integrations/supabase/client.server");
  let promo: Reduction | undefined;
  let promoCode: string | null = null;
  if (data.promo_code) {
    const { data: rows, error } = await pricingAdmin.rpc("validate_promo_code", {
      _code: data.promo_code.trim().toUpperCase(),
      _subtotal_cents: subtotal,
      _order_type: data.type,
      _email: verifiedEmail ?? undefined,
    });
    if (error) throw new Error(error.message);
    const row = rows?.[0];
    if (!row?.valid) throw new Error(row?.message || "That promo code isn't valid.");
    promoCode = row.code;
    promo = { type: row.discount_type, value: row.discount_value };
  }
  let member: Reduction | undefined;
  if (scheme === "public" && verifiedEmail) {
    const { data: rows, error } = await pricingAdmin.rpc("get_customer_discount", {
      _email: verifiedEmail,
    });
    if (error) throw new Error("Unable to verify membership pricing.");
    member = memberReduction(rows?.[0]);
  }
  let customer: Parameters<typeof quoteCheckoutPricing>[0]["customer"];
  let stamps_before = 0;
  if (userId && verifiedEmail && scheme !== "tab") {
    const { data: profile, error } = await pricingAdmin
      .from("profiles")
      .select("loyalty_points,drink_stamps,free_drinks_available")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw new Error("Could not verify loyalty balance.");
    customer = {
      verified: true,
      pointsBalance: profile?.loyalty_points ?? 0,
      freeDrinks: profile?.free_drinks_available ?? 0,
    };
    stamps_before = profile?.drink_stamps ?? 0;
  }
  const tip_cents = data.account_code ? 0 : Math.max(0, Math.min(TIP_MAX_CENTS, data.tip_cents));
  const pricingFacts = {
    lines: priced,
    scheme,
    deliveryCents: delivery_fee,
    tipCents: tip_cents,
    staff: staff_member_id
      ? { type: "percent" as const, value: staff_discount_percent }
      : undefined,
    member,
    promo,
    points: data.points_to_redeem,
    customer,
  } as const;
  // Validate selected rewards before taking any voucher hold.
  const estimate = quoteCheckoutPricing(pricingFacts);
  const total =
    estimate.subtotalCents +
    estimate.deliveryCents -
    (estimate.benefitSource === "points" ? 0 : estimate.retailDiscountCents);
  const reference = `WEBSITE-ORDER-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { randomBytes, randomUUID } = await import("node:crypto");
  const { hashTrackingToken } = await import("./order-access.server");
  const tracking_token = randomBytes(32).toString("base64url");
  const tracking_token_hash = hashTrackingToken(tracking_token);
  // Pre-generated so the SumUp checkout can carry a wallet redirect URL that
  // points back at this exact order.
  const order_id = randomUUID();

  // Court vouchers: code + separately issued PIN, with a tokenised reservation
  // so one failed checkout can never release another concurrent order's hold.
  let voucher_cents = 0;
  let voucher_holder_id: string | null = null;
  let voucher_holder_name: string | null = null;
  let voucher_reservation_token: string | null = null;
  {
    const vCode = (data.voucher_code || "").trim();
    if (vCode) {
      if (!data.voucher_pin) throw new Error("Enter the six-digit voucher PIN.");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { callOperationsRpc } = await import("./ops-rpc");
      voucher_reservation_token = randomUUID();
      const reserved = await callOperationsRpc<
        Array<{
          holder_id: string;
          holder_name: string | null;
          voucher_code: string;
          reserved_cents: number;
          reservation_token: string;
        }>
      >(supabaseAdmin, "reserve_juror_voucher", {
        _code: vCode,
        _pin: data.voucher_pin,
        _amount_cents: subtotal,
        _reservation_token: voucher_reservation_token,
        _channel: "online",
      });
      const v = reserved[0];
      if (!v) throw new Error("That voucher could not be reserved.");
      voucher_cents = v.reserved_cents;
      voucher_holder_id = v.holder_id;
      voucher_holder_name = v.holder_name ?? v.voucher_code;
      // A successful voucher reservation (including 0 after an earlier paid
      // redemption today) qualifies for this purchase's food-only discount.
      // A PIN setup or ID/menu browse never qualifies on its own.
    }
  }

  async function releaseVoucher() {
    if (!voucher_reservation_token || voucher_cents <= 0) return;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { callOperationsRpc } = await import("./ops-rpc");
    await callOperationsRpc<boolean>(supabaseAdmin, "release_juror_voucher_reservation", {
      _reservation_token: voucher_reservation_token,
      _reason: "Online checkout did not complete",
    });
    voucher_reservation_token = null;
  }

  // Requote using the actual locked allowance, never the client's balance.
  let quote: ReturnType<typeof quoteCheckoutPricing>;
  try {
    quote = voucher_holder_id
      ? quoteCheckoutPricing({ ...pricingFacts, reservedCents: voucher_cents })
      : estimate;
    if (
      data.expected_total_cents !== undefined &&
      data.expected_total_cents !== quote.customerDueCents
    ) {
      throw new Error(
        "Your basket price or allowance changed. Review your total before ordering again.",
      );
    }
  } catch (error) {
    await releaseVoucher();
    throw error;
  }
  const payable = quote.customerDueCents;
  delivery_fee = quote.deliveryCents;
  const points_redeemed = quote.pointsSpent;
  const points_discount = quote.benefitSource === "points" ? quote.retailDiscountCents : 0;
  const discount = quote.retailDiscountCents - points_discount;
  const staff_discount_cents = quote.benefitSource === "staff" ? quote.retailDiscountCents : 0;
  const applied_promo = quote.benefitSource === "promo" ? promoCode : null;
  const promo_discount = applied_promo ? quote.retailDiscountCents : 0;
  const juror_discount = quote.jurorDiscountCents;
  const points_earned = quote.pointsToAwardOnSettlement;
  const stamps_earned = quote.stampsToAwardOnSettlement;
  const free_drinks_used = quote.freeDrinksUsed;
  const stamps_total = stamps_before + stamps_earned;
  const drink_stamps_after = stamps_total % 10;
  const free_drinks_after =
    (customer?.freeDrinks ?? 0) - free_drinks_used + Math.floor(stamps_total / 10);

  // Charge to a house-account tab if a valid code is supplied.
  let account_id: string | null = null;
  if (data.account_code) {
    const { supabaseAdmin: sbAdmin } = await import("@/integrations/supabase/client.server");
    const { issuedCode } = await import("./judicial-session.server");
    const accessCode = judgeHandle ? issuedCode(judgeHandle) : data.account_code.trim();
    const { checkThrottle, recordAttempt, requestIdentity } = await import("./rate-limit.server");
    const identity = requestIdentity();
    if (!(await checkThrottle("account", identity)).allowed)
      throw Error("Please wait before checking your code again.");
    const { data: rows, error: acctErr } = await sbAdmin.rpc("verify_account_code", {
      _code: accessCode,
    });
    if (acctErr) {
      await releaseVoucher();
      throw new Error(acctErr.message);
    }
    const row = (rows ?? [])[0];
    await recordAttempt("account", identity, !!row);
    if (!row) {
      await releaseVoucher();
      throw new Error("That tab access code isn't valid or is no longer active.");
    }
    const { callOperationsRpc } = await import("./ops-rpc");
    const until = await callOperationsRpc<string | null>(sbAdmin, "cafe1_judicial_until", {
      _account: row.id,
    });
    if (until || judgeHandle) {
      const { activeJudge, roomOnly } = await import("./judicial");
      if (!judgeHandle || !activeJudge(accessCode, until, serviceTime) || !roomOnly(data))
        throw Error("An active judge code and delivery to the Judges’ Room are required.");
      data.customer_name = row.name;
      data.customer_email = "";
      data.customer_phone = "";
    }
    account_id = row.id;

    // The database serialises this charge with till charges and uses the
    // same outstanding balance/credits calculation, including a zero limit.
  }

  if (
    partner &&
    (!settings?.accepting_orders ||
      !hoursRows?.length ||
      payable !== partner.expected ||
      payable <= 0 ||
      account_id ||
      voucher_cents ||
      staff_member_id ||
      data.juror_id ||
      data.type === "dine_in")
  )
    throw Error("Recheck order");
  // Create SumUp checkout FIRST — if it fails, don't create a phantom unpaid order.
  let checkout_id: string | null = null;
  // Jury Lounge: a verified juror may order to the lounge and pay at the
  // Café 1 counter. The Juror ID is re-checked here — the client claim alone
  // never unlocks it.
  let pay_at_counter = false;
  if (data.pay_at_counter && !account_id && data.juror_id && data.jury_room) {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { callOperationsRpc } = await import("./ops-rpc");
      const rows = await callOperationsRpc<{ ok: boolean }>(
        supabaseAdmin,
        "cafe1_verify_juror_id",
        { _code: data.juror_id },
      );
      pay_at_counter = !!(Array.isArray(rows) ? rows[0]?.ok : false);
    } catch (e) {
      console.error("[orders] juror counter-pay check failed", e);
    }
    if (!pay_at_counter) {
      await releaseVoucher();
      throw new Error(
        "We couldn't confirm that Juror ID, so this order can't be paid at the counter.",
      );
    }
  }
  if (!account_id && !pay_at_counter && payable > 0) {
    const { createSumUpCheckout } = await import("./sumup.server");
    const itemSummary = lines
      .map((l) => `${l.qty}x ${l.name}${l.notes ? ` (${l.notes})` : ""}`)
      .join("; ");
    const sumupDescription = `WEBSITE ORDER — ${data.customer_name} — ${itemSummary}`;
    const compactSumupDescription =
      sumupDescription.length > 500 ? `${sumupDescription.slice(0, 497)}...` : sumupDescription;
    try {
      const publicAppUrl = (process.env["PUBLIC_APP_URL"] ?? "https://cafe1stalbans.co.uk").replace(
        /\/+$/,
        "",
      );
      const co = await createSumUpCheckout({
        reference,
        amount_cents: payable,
        description: compactSumupDescription,
        customer_email: data.customer_email || undefined,
        return_url: `${publicAppUrl}/order/${order_id}?token=${tracking_token}`,
        // Required for Apple Pay / Google Pay eligibility on the checkout.
        redirect_url: partner
          ? "https://mealdeck.co.uk/st-albans"
          : `${publicAppUrl}/order/${order_id}?token=${tracking_token}`,
      });
      checkout_id = co.id;
    } catch (e) {
      console.error("[SumUp] checkout create failed", e);
      await releaseVoucher();
      throw new Error(
        "We couldn't start the card payment. Please try again in a moment, or contact us if it keeps failing.",
      );
    }
  }

  // Voucher covers the whole order (and it isn't on a tab) — nothing to charge.
  const fully_covered = !account_id && payable === 0;

  // Guest checkout: anon can INSERT but not SELECT orders (PII protection), so
  // the row is written with the privileged server client after all validation.
  const { supabaseAdmin: sbWrite } = await import("@/integrations/supabase/client.server");

  // The additive pricing migration locks and consumes selected rewards/promo
  // within the order INSERT, rolling back on insufficient balance.
  const { data: order, error: orderErr } = await sbWrite
    .from("orders")
    .insert({
      id: order_id,
      ...(partner ? { source: "mealdeck", idempotency_key: partner.attempt } : {}),
      customer_id: userId,
      account_id,
      customer_name: data.customer_name,
      customer_phone: data.customer_phone,
      customer_email: data.customer_email || null,
      type: data.type,
      address_line1:
        courtRoom && data.type === "delivery"
          ? courtRoom.venue.address_line1
          : data.address_line1 || null,
      address_line2: data.address_line2 || null,
      city: courtRoom ? courtRoom.venue.city : data.city || null,
      postcode:
        courtRoom && data.type === "delivery" ? courtRoom.venue.postcode : data.postcode || null,
      delivery_notes: data.delivery_notes || null,
      jury_room: data.jury_room || null,
      court_location: judgeHandle ? "Judges room" : data.court_location || null,
      ...(judgeHandle ? { pos_terminal: "judge" } : {}),
      staff_member_id,
      staff_discount_cents,
      juror_discount_cents: juror_discount,
      company_name: data.company_name || null,
      table_number: data.table_number || null,
      schedule_mode: data.schedule_mode,
      scheduled_for: data.schedule_mode === "scheduled" ? (data.scheduled_for ?? null) : null,
      subtotal_cents: subtotal,
      delivery_fee_cents: delivery_fee,
      discount_cents: discount,
      tip_cents,
      points_redeemed,
      points_discount_cents: points_discount,
      voucher_cents,
      voucher_holder_id,
      pricing_voucher_reservation_token: voucher_cents > 0 ? voucher_reservation_token : null,
      points_earned,
      loyalty_stamps_pending: stamps_earned,
      loyalty_free_drinks_used: free_drinks_used,
      pricing_snapshot: {
        version: "court-pricing-v1",
        scheme,
        promoTerms: promo ?? null,
        ...quote,
        ...(account_id
          ? {
              customerDueCents: 0,
              tabChargeCents: payable,
              lines: quote.lines.map((l) => ({
                ...l,
                tabCents: l.personalCents,
                personalCents: 0,
              })),
            }
          : {}),
      } as Json,
      total_cents: payable,
      sumup_reference: reference,
      sumup_checkout_id: checkout_id,
      tracking_token_hash,
      promo_code: applied_promo,
      promo_discount_cents: promo_discount,
      ...(account_id
        ? {
            payment_status: "on_account" as const,
            payment_method: "account",
            status: "preparing" as const,
          }
        : {}),
      ...(pay_at_counter && !account_id
        ? {
            payment_status: "pending" as const,
            status: "preparing" as const,
            // Pending counter settlement uses the existing default method;
            // the operator records the actual cash/card tender at settlement.
          }
        : {}),
      ...(fully_covered
        ? {
            payment_status: "paid" as const,
            status: "paid" as const,
            ...(voucher_cents > 0 ? { payment_method: "voucher" } : {}),
          }
        : {}),
      ...(account_id ? { loyalty_awarded: true } : {}),
    })
    .select()
    .single();
  if (orderErr) {
    await releaseVoucher();
    throw new Error(orderErr.message);
  }

  // The migration attaches the voucher hold within the order INSERT.
  // No second request can leave an order accepted without its funded share.

  const { error: itemsErr } = await sbWrite
    .from("order_items")
    .insert(lines.map((l) => ({ ...l, order_id: order.id })));
  if (itemsErr) throw new Error(itemsErr.message);
  if (judgeHandle) {
    const { forgetJudge } = await import("./judicial-session.server");
    forgetJudge();
  }
  // Remember the delivery address for signed-in customers who asked us to.
  if (userId && data.save_address && data.type === "delivery" && data.address_line1 && data.city) {
    try {
      await sbWrite.from("customer_addresses").insert({
        user_id: userId,
        label: (data.address_label || data.company_name || "Saved address").slice(0, 40),
        company_name: data.company_name || null,
        address_line1: data.address_line1,
        address_line2: data.address_line2 || null,
        city: data.city,
        postcode: data.postcode || "",
        delivery_notes: data.delivery_notes || null,
      });
    } catch (e) {
      console.error("[addresses] save failed", e);
    }
  }

  if (fully_covered) {
    const { awardLoyaltyForOrder } = await import("./loyalty.server");
    await awardLoyaltyForOrder(order.id);
  }

  return {
    order_id: order.id,
    order_number: order.order_number,
    total_cents: payable,
    gross_total_cents: total,
    tip_cents,
    points_redeemed,
    points_discount_cents: points_discount,
    voucher_cents,
    voucher_holder_name,
    checkout_id,
    tracking_token,
    payment_configured: !!checkout_id || fully_covered || pay_at_counter,
    pay_at_counter,
    on_tab: !!account_id,
    fully_covered,
    free_drinks_used,
    drink_stamps: drink_stamps_after,
    free_drinks_available: free_drinks_after,
  };
});

export const updateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        checked: z.array(z.string().max(8192)).max(500).optional(),
        status: z.enum([
          "paid",
          "preparing",
          "ready",
          "out_for_delivery",
          "delivered",
          "completed",
          "cancelled",
          "refunded",
        ]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const now = new Date().toISOString();
    const patch = {
      status: data.status,
      ...(data.status === "ready" ? { ready_at: now } : {}),
      ...(data.status === "out_for_delivery" ? { picked_up_at: now } : {}),
      ...(data.status === "delivered" || data.status === "completed" ? { delivered_at: now } : {}),
    };
    if (data.status === "ready") {
      const { data: lines, error: readError } = await context.supabase
        .from("order_items")
        .select("id,menu_item_id,name,qty,notes")
        .eq("order_id", data.order_id);
      if (readError || !lines || !allChecked(lines, data.checked ?? []))
        throw new Error("Order changed. Check all current items first.");
    }
    let change = context.supabase.from("orders").update(patch).eq("id", data.order_id);
    if (data.status === "ready") change = change.eq("status", "preparing");
    if (data.status === "completed") change = change.eq("status", "ready");
    const { error } = await change.select("id").single();
    if (error) throw new Error(error.message);

    // If this ticket originated on Deliveroo, mirror the status back to their
    // Orders API so the courier + customer app stay in sync.
    try {
      const { data: o } = await context.supabase
        .from("orders")
        .select("source, deliveroo_order_id")
        .eq("id", data.order_id)
        .maybeSingle();
      if (o?.source === "deliveroo" && o.deliveroo_order_id) {
        const { pushDeliverooStatus } = await import("./deliveroo-sync.server");
        await pushDeliverooStatus(o.deliveroo_order_id, data.status);
      }
    } catch (e) {
      console.error("[deliveroo] mirror status failed", e);
    }

    // Tell the customer their order is ready / on its way / complete.
    if (
      data.status === "ready" ||
      data.status === "out_for_delivery" ||
      data.status === "delivered" ||
      data.status === "completed"
    ) {
      try {
        const { notifyOrderStatus } = await import("./push-notify.server");
        await notifyOrderStatus(data.order_id, data.status);
      } catch (e) {
        console.error("[notify] order status alert failed", e);
      }
    }

    return { ok: true };
  });

export const setOrderFulfilment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        type: z.enum(["dine_in", "collection", "delivery"]),
        table_number: z.string().max(10).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("orders")
      .update({
        type: data.type,
        table_number: data.type === "dine_in" ? (data.table_number ?? null) : null,
      })
      .eq("id", data.order_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Cancels an unpaid house-tab order from the kitchen display or the orders
 * list. The database function removes the charge from the tab balance and
 * records who cancelled it and why.
 */
export const cancelTabOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        reason: z.string().min(3).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("cafe1_cancel_tab_order", {
      _order_id: data.order_id,
      _reason: data.reason,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Marks a single house-tab order as paid (cash, card, bank transfer or other)
 * so it leaves the unpaid tab balance instead of being cancelled.
 */
export const settleTabOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        method: z.enum(["cash", "card", "bank_transfer", "other"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("cafe1_settle_tab_order", {
      _order_id: data.order_id,
      _method: data.method,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Move a ticket to a different area (jury / judges / public / web / a delivery
 * partner) when it landed on the wrong side. Staff cannot update orders
 * directly under RLS, so this goes through the audited database function.
 */
export const setOrderChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        channel: z.enum([
          "jury",
          "judge",
          "public",
          "web",
          "deliveroo",
          "just_eat",
          "uber_eats",
          "tgtg",
        ]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    // Call through the client object so the SDK retains its internal REST
    // context. Aliasing or binding `rpc` can leave that context undefined.
    const { error } = await context.supabase.rpc("cafe1_reassign_order_channel", {
      _order_id: data.order_id,
      _channel: data.channel,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Let a kitchen chef self-allocate an active ticket so the whole kitchen
 * knows who is preparing it. Stored as short initials (e.g. "KS").
 */
export const setOrderPreparedBy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        initials: z.string().max(3).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("cafe1_set_prepared_by", {
      _order_id: data.order_id,
      _initials: data.initials ?? "",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const markPaidManually = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        method: z.enum(["cash", "card"]).optional(),
        sumup_transaction_id: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: current, error: readError } = await context.supabase
      .from("orders")
      .select("payment_status, status, total_cents")
      .eq("id", data.order_id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!current) throw new Error("Order not found");
    // House-tab charges with an amount carry their own audited settle path,
    // which records the payment and takes the charge off the tab balance. A £0
    // tab charge has no payment to record, and the settle function rejects it.
    if (current.payment_status === "on_account" && current.total_cents > 0) {
      throw new Error("Use the tab settle action for house-tab orders");
    }

    const patch: Database["public"]["Tables"]["orders"]["Update"] = {
      payment_status: "paid",
      // Never rewind a ticket that has already moved on to the kitchen.
      status: statusAfterMarkPaid(current.status),
      sumup_transaction_id: data.sumup_transaction_id ?? null,
    };
    if (data.method) patch.payment_method = data.method;

    const { error } = await context.supabase.from("orders").update(patch).eq("id", data.order_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const assignDriver = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ order_id: z.string().uuid(), driver_id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("orders")
      .update({
        driver_id: data.driver_id,
        status: "out_for_delivery",
        picked_up_at: new Date().toISOString(),
      })
      .eq("id", data.order_id);
    if (error) throw new Error(error.message);
    try {
      const { notifyOrderStatus } = await import("./push-notify.server");
      await notifyOrderStatus(data.order_id, "out_for_delivery");
    } catch (e) {
      console.error("[notify] driver assignment alert failed", e);
    }
    return { ok: true };
  });

export const listDrivers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles, error } = await context.supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "driver");
    if (error) throw new Error(error.message);
    const ids = (roles ?? []).map((r) => r.user_id);
    if (!ids.length)
      return [] as {
        id: string;
        full_name: string | null;
        email: string | null;
      }[];
    const { data: profs } = await context.supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", ids);
    return (profs ?? []) as {
      id: string;
      full_name: string | null;
      email: string | null;
    }[];
  });

/**
 * A driver picks up an unassigned delivery job themselves (shift working).
 * Fails if another driver claimed it first.
 */
export const claimDeliveryJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ order_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const [{ data: isDriver }, { data: isAdmin }] = await Promise.all([
      context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "driver",
      }),
      context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      }),
    ]);
    if (!isDriver && !isAdmin) throw new Error("Forbidden");

    const { data: rows, error } = await context.supabase
      .from("orders")
      .update({
        driver_id: context.userId,
        status: "out_for_delivery" as const,
        picked_up_at: new Date().toISOString(),
      })
      .eq("id", data.order_id)
      .is("driver_id", null)
      .eq("type", "delivery")
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("Another driver already took that job.");
    try {
      const { notifyOrderStatus } = await import("./push-notify.server");
      await notifyOrderStatus(data.order_id, "out_for_delivery");
    } catch (e) {
      console.error("[notify] driver claim alert failed", e);
    }
    return { ok: true };
  });
