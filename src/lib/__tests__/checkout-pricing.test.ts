import { describe, expect, it } from "vitest";
import { pricedUnits, quoteCheckoutPricing, retailEligibleCents } from "@/lib/checkout-pricing";
import { calculateCounterDue } from "@/lib/counter-pricing";
import { affordableTiers, rewardDiscountCents } from "@/lib/loyalty-tiers";

const line = (id: string, unitCents: number, opts = {}) => ({
  id,
  qty: 1,
  unitCents,
  baseCents: unitCents,
  beverage: false,
  loyaltyDrink: false,
  mealDeal: false,
  ...opts,
});
const customer = { verified: true, pointsBalance: 200, freeDrinks: 2 };
const percent = (value: number) => ({ type: "percent" as const, value });
describe("St Albans checkout pricing adapter", () => {
  it("protects meal deals including paid upgrades and never stacks staff/member/promos", () => {
    const lines = pricedUnits([line("deal", 650, { mealDeal: true }), line("extra", 500)]);
    const q = quoteCheckoutPricing({
      lines,
      scheme: "public",
      deliveryCents: 0,
      staff: percent(10),
      member: { type: "fixed_amount", value: 100 },
      promo: percent(20),
      customer,
    });
    expect(q).toMatchObject({
      benefitSource: "promo",
      retailDiscountCents: 100,
      customerDueCents: 1050,
      pointsSpent: 0,
      freeDrinksUsed: 0,
    });
  });
  it("selects the actual largest staff/member benefit rather than adding them", () => {
    const lines = pricedUnits([line("food", 1000)]);
    expect(
      quoteCheckoutPricing({
        lines,
        scheme: "public",
        deliveryCents: 0,
        staff: percent(15),
        member: { type: "fixed_amount", value: 200 },
      }),
    ).toMatchObject({ benefitSource: "member", retailDiscountCents: 200 });
  });
  it("retains zero-rated approved staff without misattributing member benefit", () => {
    expect(
      quoteCheckoutPricing({
        lines: pricedUnits([line("food", 800)]),
        scheme: "public",
        deliveryCents: 0,
        staff: percent(0),
        member: percent(10),
      }),
    ).toMatchObject({ benefitSource: "member", retailDiscountCents: 80 });
  });
  it("free delivery competes with rather than stacks merchandise discounts", () => {
    expect(
      quoteCheckoutPricing({
        lines: pricedUnits([line("food", 800)]),
        scheme: "public",
        deliveryCents: 299,
        staff: percent(10),
        member: { type: "free_delivery", value: 0 },
      }),
    ).toMatchObject({
      benefitSource: "member",
      retailDiscountCents: 0,
      deliveryCents: 0,
      customerDueCents: 800,
    });
  });
  it("charges a full reward only against eligible merchandise", () => {
    const lines = pricedUnits([line("deal", 600, { mealDeal: true }), line("food", 200)]);
    expect(retailEligibleCents(lines)).toBe(200);
    expect(() =>
      quoteCheckoutPricing({ lines, scheme: "public", deliveryCents: 299, points: 50, customer }),
    ).toThrow(/full value/);
    expect(affordableTiers(200, 249)).toEqual([]);
    expect(rewardDiscountCents(50, 249)).toBe(0);
  });
  it("does not allow points plus promo, or points on either court scheme", () => {
    const lines = pricedUnits([line("food", 800)]);
    expect(() =>
      quoteCheckoutPricing({
        lines,
        scheme: "public",
        deliveryCents: 0,
        points: 50,
        promo: percent(10),
        customer,
      }),
    ).toThrow();
    for (const scheme of ["juror", "tab"] as const) {
      expect(() =>
        quoteCheckoutPricing({ lines, scheme, deliveryCents: 0, points: 50, customer }),
      ).toThrow();
    }
  });
  it("discounts only the coffee base and never stamps a free drink", () => {
    const lines = pricedUnits([
      line("coffee", 350, { baseCents: 300, beverage: true, loyaltyDrink: true }),
    ]);
    expect(
      quoteCheckoutPricing({ lines, scheme: "public", deliveryCents: 0, customer }),
    ).toMatchObject({
      benefitSource: "free-drink",
      retailDiscountCents: 300,
      freeDrinksUsed: 1,
      customerDueCents: 50,
      stampsToAwardOnSettlement: 0,
    });
  });
  it("agrees with actual till preview on food-first mixed baskets", () => {
    for (const [food, drink, voucher] of [
      [800, 200, 571],
      [500, 300, 571],
      [600, 0, 571],
      [1500, 200, 1217],
      [800, 200, 0],
    ]) {
      const lines = pricedUnits([line("food", food), line("drink", drink, { beverage: true })]);
      const online = quoteCheckoutPricing({
        lines,
        scheme: "juror",
        deliveryCents: 0,
        reservedCents: voucher,
      });
      const till = calculateCounterDue({
        subtotalCents: food + drink,
        foodSubtotalCents: food,
        voucherRemainingCents: voucher,
      });
      expect([online.customerDueCents, online.voucherCents, online.jurorDiscountCents]).toEqual([
        till.dueCents,
        till.voucherCents,
        till.discountCents,
      ]);
    }
  });
  it("till manual benefit is scoped to non-deals and not applied to a juror", () => {
    const base = {
      subtotalCents: 1000,
      foodSubtotalCents: 1000,
      retailEligibleSubtotalCents: 400,
      manualDiscountType: "percent" as const,
      manualDiscountValue: 10,
    };
    expect(calculateCounterDue(base).manualDiscountCents).toBe(40);
    expect(calculateCounterDue({ ...base, voucherRemainingCents: 571 }).manualDiscountCents).toBe(
      0,
    );
  });
  it("tab gets no automatic staff benefit or loyalty accrual", () => {
    const q = quoteCheckoutPricing({
      lines: pricedUnits([line("food", 1000)]),
      scheme: "tab",
      deliveryCents: 0,
      customer,
      staff: percent(20),
    });
    expect(q).toMatchObject({
      customerDueCents: 1000,
      retailDiscountCents: 0,
      pointsToAwardOnSettlement: 0,
      freeDrinksUsed: 0,
    });
  });
});
