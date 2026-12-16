import { JUROR_FOOD_DISCOUNT_PERCENT } from "@/lib/juror";

export function calculateCounterDue(input: {
  subtotalCents: number;
  foodSubtotalCents: number;
  voucherRemainingCents?: number;
  retailEligibleSubtotalCents?: number;
  /** Scheme members only: the 10% food discount needs an opted-in juror. */
  optedIn?: boolean;
  /** A single manual retail benefit, only on non-deal items. */
  manualDiscountType?: "percent" | "fixed_amount" | null;
  manualDiscountValue?: number;
}) {
  const subtotalCents = Math.max(0, Math.trunc(input.subtotalCents));
  const foodSubtotalCents = Math.min(
    subtotalCents,
    Math.max(0, Math.trunc(input.foodSubtotalCents)),
  );
  const voucherCents = Math.min(
    subtotalCents,
    Math.max(0, Math.trunc(input.voucherRemainingCents ?? 0)),
  );
  const discountCents =
    input.voucherRemainingCents === undefined || input.optedIn === false
      ? 0
      : Math.round(
          (Math.max(0, foodSubtotalCents - voucherCents) * JUROR_FOOD_DISCOUNT_PERCENT) / 100,
        );
  const beforeManual = Math.max(0, subtotalCents - voucherCents - discountCents);
  const eligibleSubtotal = Math.min(
    subtotalCents,
    Math.max(0, Math.trunc(input.retailEligibleSubtotalCents ?? subtotalCents)),
  );
  const rawManual =
    input.voucherRemainingCents === undefined &&
    input.manualDiscountType &&
    (input.manualDiscountValue ?? 0) > 0
      ? input.manualDiscountType === "percent"
        ? Math.round((eligibleSubtotal * Math.min(100, input.manualDiscountValue ?? 0)) / 100)
        : Math.trunc(input.manualDiscountValue ?? 0)
      : 0;
  const manualDiscountCents = Math.min(Math.max(0, rawManual), beforeManual, eligibleSubtotal);
  return {
    subtotalCents,
    voucherCents,
    discountCents,
    manualDiscountCents,
    dueCents: beforeManual - manualDiscountCents,
  };
}
