/**
 * Books Uber Direct for eligible public delivery orders only.
 */
import { pickupTime, publicCourier } from "./dispatch-time";
import { NAP } from "./nap";
import type { UberAddress } from "./uber-direct.server";
import {
  courierDispatchGate,
  ELIGIBLE_COURIER_ORDER_STATES,
} from "./courier-dispatch-policy";

export type DispatchResult =
  | {
      ok: true;
      delivery_id: string;
      tracking_url?: string | null;
      fee_cents?: number | null;
    }
  | { ok: false; reason: string; retryable?: boolean };

const PICKUP_ADDRESS: UberAddress = {
  street_address: [NAP.streetAddress],
  city: NAP.addressLocality,
  state: NAP.addressRegion,
  zip_code: NAP.postalCode,
  country: "GB",
};

/**
 * Decides whether an order should be fulfilled by Uber and, when it should,
 * books the courier. Safe to call more than once — it no-ops when a courier
 * has already been booked.
 */
export async function dispatchUberForOrder(
  orderId: string,
): Promise<DispatchResult> {
  const { uberDirectConfigured, createDelivery } = await import(
    "./uber-direct.server"
  );
  if (!uberDirectConfigured())
    return { ok: false, reason: "Uber Direct is not configured" };

  const { supabaseAdmin } = await import(
    "@/integrations/supabase/client.server"
  );
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select(
      "id, order_number, site_id, schedule_mode, scheduled_for, account_id, updated_at, type, source, jury_room, court_location, staff_member_id, voucher_cents, pos_terminal, status, payment_status, customer_name, customer_phone, address_line1, address_line2, city, postcode, company_name, delivery_notes, total_cents, courier_provider, courier_external_id, courier_status",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return { ok: false, reason: "Order not found" };
  const gate = courierDispatchGate(order);
  if (gate.action === "booked") {
    return { ok: true, delivery_id: gate.deliveryId };
  }
  if (gate.action === "blocked") {
    return { ok: false, reason: gate.reason, retryable: gate.retryable };
  }
  if (!order.postcode)
    return { ok: false, reason: "No delivery postcode on the order" };

  const { data: settings } = await supabaseAdmin
    .from("business_settings")
    .select(
      "delivery_origin_postcode, delivery_radius_m, uber_direct_enabled, uber_direct_max_radius_m, uber_direct_test_mode, prep_minutes, delivery_minutes",
    )
    .eq("site_id", order.site_id)
    .maybeSingle();
  if (!settings?.uber_direct_enabled)
    return { ok: false, reason: "Uber fulfilment is switched off" };

  if (
    !publicCourier(
      order.source,
      Boolean(
        order.account_id ||
          /magistrates.{0,3} court|crown court/i.test(
            order.address_line1 ?? "",
          ),
      ),
    ) ||
    order.payment_status !== "paid"
  )
    return {
      ok: false,
      reason: "Use staff handover for internal or unsettled orders",
    };
  const pickupReadyAt = pickupTime(
    order.schedule_mode,
    order.scheduled_for,
    settings.prep_minutes ?? 15,
    settings.delivery_minutes ?? 45,
  );
  if (!pickupReadyAt)
    return {
      ok: false,
      reason: "Check the scheduled delivery time before dispatch",
    };
  const { geocodePostcode, distanceMeters } = await import("./delivery.server");
  const [origin, dest] = await Promise.all([
    geocodePostcode(settings.delivery_origin_postcode),
    geocodePostcode(order.postcode),
  ]);
  if (!origin || !dest)
    return {
      ok: false,
      reason: "Could not locate the delivery postcode",
      retryable: true,
    };
  const distance = Math.round(distanceMeters(origin, dest));

  if (distance > (settings.uber_direct_max_radius_m ?? 8000)) {
    return { ok: false, reason: "Beyond the Uber delivery limit" };
  }

  const { data: items } = await supabaseAdmin
    .from("order_items")
    .select("name, qty, unit_price_cents")
    .eq("order_id", order.id);

  const dropoff: UberAddress = {
    street_address: [
      order.address_line1 ?? "",
      order.address_line2 ?? "",
    ].filter(Boolean),
    city: order.city || "St Albans",
    state: "Hertfordshire",
    zip_code: order.postcode,
    country: "GB",
  };
  if (dropoff.street_address.length === 0) {
    return { ok: false, reason: "No street address on the order" };
  }

  const notes = [
    order.company_name ? `Company: ${order.company_name}` : "",
    order.delivery_notes ?? "",
  ]
    .filter(Boolean)
    .join(" — ");

  // Atomic order-row compare-and-set: concurrent webhook, staff and checkout
  // paths must not issue two independent paid courier bookings. The claim is
  // durable until a provider outcome is saved or reviewed by management.
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from("orders")
    .update({
      courier_provider: "uber_direct",
      courier_status: "booking",
      courier_error: null,
    })
    .eq("id", order.id)
    .is("jury_room", null)
    .is("court_location", null)
    .is("staff_member_id", null)
    .eq("source", order.source)
    .is("courier_provider", null)
    .is("courier_external_id", null)
    .is("courier_status", null)
    .eq("payment_status", "paid")
    .eq("updated_at", order.updated_at)
    .is("account_id", null)
    .in("status", [...ELIGIBLE_COURIER_ORDER_STATES])
    .select("id")
    .maybeSingle();
  if (claimError) {
    console.error("[uber] dispatch reservation failed", claimError);
    return {
      ok: false,
      reason: "Could not reserve a courier booking",
      retryable: true,
    };
  }
  if (!claimed) {
    return {
      ok: false,
      reason:
        "Courier dispatch already started or order is no longer eligible; refresh before retrying",
      retryable: false,
    };
  }

  try {
    const delivery = await createDelivery({
      externalId: `cafe1-${order.order_number}`,
      pickup: {
        name: NAP.name,
        address: PICKUP_ADDRESS,
        phone: NAP.telephone,
        notes: `Order #${order.order_number} — collect from the counter`,
      },
      dropoff: {
        name: order.customer_name,
        address: dropoff,
        phone: order.customer_phone,
        ...(notes ? { notes } : {}),
      },
      manifestItems: (items ?? []).map((i) => ({
        name: i.name,
        quantity: i.qty,
        price: i.unit_price_cents,
      })),
      totalCents: order.total_cents,
      pickupReadyAt,
      testMode: settings.uber_direct_test_mode ?? true,
    });

    if (!delivery.id)
      throw new Error("Uber did not return a delivery reference");
    const { data: linked, error: linkError } = await supabaseAdmin
      .from("orders")
      .update({
        courier_external_id: delivery.id,
        courier_status: delivery.status,
        courier_tracking_url: delivery.tracking_url ?? null,
        courier_fee_cents: delivery.fee ?? null,
        courier_dispatched_at: new Date().toISOString(),
        courier_error: null,
      })
      .eq("id", order.id)
      .eq("courier_provider", "uber_direct")
      .eq("courier_status", "booking")
      .is("courier_external_id", null)
      .select("id")
      .maybeSingle();
    if (linkError || !linked) {
      throw new Error(
        "Courier may have been booked but linking it to the order failed",
      );
    }

    return {
      ok: true,
      delivery_id: delivery.id,
      tracking_url: delivery.tracking_url ?? null,
      fee_cents: delivery.fee ?? null,
    };
  } catch (e) {
    // The network may fail AFTER Uber accepted the booking. Never clear the
    // claim or auto-retry: that can commission a second paid courier.
    const reason =
      e instanceof Error ? e.message : "Uber booking outcome unknown";
    const { error: reviewError } = await supabaseAdmin
      .from("orders")
      .update({
        courier_status: "booking_review",
        courier_error:
          `Check the Uber Direct portal before retrying: ${reason}`.slice(
            0,
            500,
          ),
      })
      .eq("id", order.id)
      .eq("courier_provider", "uber_direct")
      .eq("courier_status", "booking")
      .is("courier_external_id", null);
    if (reviewError)
      console.error(
        "[uber] cannot mark booking for reconciliation",
        reviewError,
      );
    return {
      ok: false,
      reason:
        "Uber booking outcome needs manager reconciliation before another dispatch",
      retryable: false,
    };
  }
}
