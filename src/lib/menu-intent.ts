import type { OrderContext } from "./order-context";
import { ukPostcode } from "./partner-coverage";

export function hasPublicMethod(context: OrderContext | null) {
  if (!context || context.jury_room) return false;
  if (context.mode === "delivery")
    return (
      typeof context.postcode === "string" &&
      !!ukPostcode(context.postcode) &&
      typeof context.distance_m === "number" &&
      Number.isFinite(context.distance_m) &&
      context.distance_m >= 0
    );
  return context.mode === "collection" || context.mode === "dine_in";
}

export function requiresOrderSetup(context: OrderContext | null, itemCount: number) {
  return itemCount > 0 && context === null;
}
