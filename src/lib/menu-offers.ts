import { money } from "./format";

export type PublicOffer = {
  code: string;
  discount_type: "free_delivery" | "fixed_amount" | "percent";
  discount_value: number;
  min_subtotal_cents: number;
  first_order_only: boolean;
  applies_to: string;
  expires_at: string | null;
};

export function offerText(offer: PublicOffer) {
  const delivery = offer.discount_type === "free_delivery";
  const headline = delivery
    ? "Free delivery"
    : offer.discount_type === "percent"
      ? offer.discount_value + "% off"
      : money(offer.discount_value) + " off";
  const terms = [
    delivery
      ? "Delivery only"
      : (
          {
            delivery: "Delivery only",
            collection: "Collection only",
            dine_in: "Dine in only",
          } as Record<string, string>
        )[offer.applies_to],
    offer.min_subtotal_cents ? "Spend " + money(offer.min_subtotal_cents) + " or more" : "",
    offer.first_order_only ? "First order only" : "",
    offer.expires_at
      ? "Until " +
        new Date(offer.expires_at).toLocaleString("en-GB", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Europe/London",
        })
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return { headline, terms };
}

// Keep only the selected public code in this tab. No entitlement or price is stored.
const key = "cafe1-offer-choice";
export function rememberOffer(code: string) {
  try {
    if (code) sessionStorage.setItem(key, code);
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
export function selectedOffer() {
  try {
    return sessionStorage.getItem(key)?.slice(0, 40) || "";
  } catch {
    return "";
  }
}

export function promoContext(subtotal: number, mode: string, email: string) {
  return JSON.stringify([subtotal, mode, email.trim().toLowerCase()]);
}
