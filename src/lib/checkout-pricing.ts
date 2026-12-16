import {
  quoteReviewPrice,
  type Benefit,
  type Line,
  type Policy,
  type Reduction,
} from "./court-pricing";
import { tierForPoints } from "./loyalty-tiers";

/**
 * Proposed PR64 policy: only on the isolated review branch until business and
 * transaction acceptance. Do not deploy before the accompanying migration.
 */
export const COURT_PRICING_POLICY: Policy = {
  voucherAllocation: "food-first",
  retailDiscountOnDeals: false,
  jurorFoodDiscountOnDeals: true,
  loyaltyEarn: "personal-spend",
  allowJudgeRetailBenefits: false,
};

type PricedItem = {
  id: string;
  qty: number;
  unitCents: number;
  baseCents: number;
  beverage: boolean;
  loyaltyDrink: boolean;
  mealDeal: boolean;
};

/** Treat deal + selected upgrades as protected. Only the standalone hot-drink
 * base component can earn a stamp; paid add-ons are not free with a reward. */
export function pricedUnits(items: PricedItem[]): Line[] {
  return items.flatMap((item, i) =>
    Array.from({ length: item.qty }, (_, n) => {
      const id = `${item.id}:${i}:${n}`;
      if (
        item.loyaltyDrink &&
        item.beverage &&
        !item.mealDeal &&
        item.baseCents > 0 &&
        item.baseCents <= item.unitCents
      ) {
        const base: Line = {
          id: id + ":base",
          kind: "beverage",
          cents: item.baseCents,
          loyaltyDrink: true,
        };
        return item.unitCents > item.baseCents
          ? [
              base,
              {
                id: id + ":extra",
                kind: "beverage" as const,
                cents: item.unitCents - item.baseCents,
              },
            ]
          : [base];
      }
      return [
        {
          id,
          kind: item.beverage ? ("beverage" as const) : ("food" as const),
          cents: item.unitCents,
          mealDeal: item.mealDeal,
        },
      ];
    }).flat(),
  );
}

export function retailEligibleCents(lines: Line[]) {
  return lines.reduce((sum, line) => sum + (line.mealDeal ? 0 : line.cents), 0);
}

type CheckoutFacts = {
  lines: Line[];
  scheme: "public" | "juror" | "tab";
  deliveryCents: number;
  tipCents?: number;
  staff?: Reduction;
  member?: Reduction;
  promo?: Reduction;
  points?: number;
  customer?: { verified: boolean; pointsBalance: number; freeDrinks: number };
  reservedCents?: number;
};

/** Explicit promo or full-value points take priority. Otherwise choose the
 * greatest staff/member saving, or an available free drink when neither
 * staff nor member provides a saving. No second benefit is consumed. */
export function quoteCheckoutPricing(facts: CheckoutFacts) {
  if (facts.promo && facts.points) throw Error("Choose either a promo or a points reward.");
  if (facts.scheme !== "public" && (facts.promo || facts.points)) {
    throw Error("Retail rewards cannot be combined with court vouchers or tabs.");
  }
  const common = {
    lines: facts.lines,
    channel: "online" as const,
    deliveryCents: facts.deliveryCents,
    tipCents: facts.tipCents,
    customer: facts.scheme === "tab" ? undefined : facts.customer,
    staff: facts.staff,
    member: facts.member,
    promo: facts.promo,
    ...(facts.reservedCents === undefined
      ? {}
      : {
          juror: {
            verified: true,
            reservedCents: facts.reservedCents,
            priorSettledUse: facts.reservedCents === 0,
          },
        }),
  };
  const run = (benefit: Benefit) =>
    quoteReviewPrice(
      {
        ...common,
        benefit,
        pointsToRedeem: benefit === "points" ? facts.points : undefined,
      },
      COURT_PRICING_POLICY,
    );
  if (facts.scheme !== "public") return run("none");
  if (facts.points) {
    const tier = tierForPoints(facts.points);
    if (
      !tier ||
      !facts.customer?.verified ||
      facts.customer.pointsBalance < tier.points ||
      tier.value_cents > retailEligibleCents(facts.lines)
    ) {
      throw Error(
        "This points reward requires its full value in eligible items and enough points.",
      );
    }
    return run("points");
  }
  if (facts.promo) {
    const quote = run("promo");
    if (quote.benefitSource !== "promo")
      throw Error("This promo provides no discount on the eligible items or delivery.");
    return quote;
  }
  if (facts.staff || facts.member) {
    const quote = run("staff-or-member");
    if (quote.benefitSource !== "none") return quote;
  }
  if (
    facts.customer?.verified &&
    facts.customer.freeDrinks > 0 &&
    facts.lines.some((l) => l.loyaltyDrink)
  )
    return run("free-drink");
  return run("none");
}

export function memberReduction(
  row:
    | { discount_type?: string | null; percent?: number | null; amount_cents?: number | null }
    | null
    | undefined,
): Reduction | undefined {
  if (!row) return undefined;
  if (row.discount_type === "free_delivery") return { type: "free_delivery", value: 0 };
  if (row.discount_type === "fixed_amount")
    return { type: "fixed_amount", value: row.amount_cents ?? 0 };
  return { type: "percent", value: row.percent ?? 0 };
}
