/** PR #64 pricing contract (review-branch policy). Pure integer-pence arithmetic.
 * Never accept these inputs from a client: adapters must obtain verified catalogue,
 * identity, reservation, account and reward facts from authoritative services.
 * This module does not reserve, charge, redeem, claim, or persist anything.
 */
export type Line = {
  id: string; // unique immutable priced unit/component ID
  kind: "food" | "beverage";
  cents: number;
  mealDeal?: boolean;
  // Only a standalone, eligible coffee/tea base component; not a free bundle drink.
  loyaltyDrink?: boolean;
};
export type Policy = {
  voucherAllocation: "food-first" | "drink-first" | "pro-rata";
  retailDiscountOnDeals: boolean;
  jurorFoodDiscountOnDeals: boolean;
  loyaltyEarn: "personal-spend" | "none";
  // Owner approval required before release.
  allowJudgeRetailBenefits: boolean;
};
export type Reduction = { type: "percent" | "fixed_amount" | "free_delivery"; value: number };
export type BenefitSource =
  "staff" | "member" | "promo" | "manual" | "points" | "free-drink" | "none";
export type Benefit = "none" | "staff-or-member" | "promo" | "manual" | "points" | "free-drink";
export type ReviewInput = {
  lines: Line[];
  channel: "online" | "till";
  // A reservation is obtained outside this module, under the existing locked daily ledger.
  juror?: { reservedCents: number; verified: boolean; priorSettledUse: boolean };
  judge?: { authorised: boolean; remainingCreditCents: number };
  deliveryCents?: number;
  tipCents?: number;
  // Intrinsic court fulfilment benefit, not a promotional discount. Server-verified room only.
  approvedCourtDelivery?: boolean;
  staff?: Reduction;
  member?: Reduction;
  promo?: Reduction;
  manual?: Reduction & { reason: string; operatorAuthorised: boolean };
  customer?: { verified: boolean; pointsBalance: number; freeDrinks: number };
  benefit: Benefit;
  pointsToRedeem?: number;
};
const MAX_CENTS = 1_000_000;
const TIERS = new Map([
  [50, 250],
  [100, 600],
  [200, 1300],
]);
const assert = (condition: unknown, message: string): void => {
  if (!condition) throw new Error(message);
};
const money = (n: number, field: string): number => {
  assert(Number.isSafeInteger(n) && n >= 0 && n <= MAX_CENTS, `Invalid ${field}`);
  return n;
};
const sum = (ns: number[]): number => ns.reduce((a, b) => a + b, 0);
const pct = (cents: number, rate: number) => Math.round((cents * rate) / 100);

/** Largest remainder; stable line-ID tie break. Returns exact cents and never exceeds a line. */
function allocate(amount: number, remaining: number[], ids: string[]): number[] {
  const base = sum(remaining);
  assert(amount >= 0 && amount <= base, "Allocation exceeds eligible amount");
  if (!base) return remaining.map(() => 0);
  const floors = remaining.map((c) => Math.floor((amount * c) / base));
  const order = remaining
    .map((c, i) => ({ i, rem: (amount * c) % base }))
    .sort((a, b) => b.rem - a.rem || (ids[a.i] < ids[b.i] ? -1 : ids[a.i] > ids[b.i] ? 1 : 0));
  let left = amount - sum(floors);
  for (const { i } of order) {
    if (left === 0) break;
    if (floors[i] < remaining[i]) {
      floors[i]++;
      left--;
    }
  }
  assert(left === 0, "Incomplete allocation");
  return floors;
}

export function quoteReviewPrice(input: ReviewInput, policy: Policy) {
  assert(
    ["food-first", "drink-first", "pro-rata"].includes(policy.voucherAllocation),
    "Allocation policy required",
  );
  assert(
    typeof policy.retailDiscountOnDeals === "boolean" &&
      typeof policy.jurorFoodDiscountOnDeals === "boolean" &&
      typeof policy.allowJudgeRetailBenefits === "boolean" &&
      ["personal-spend", "none"].includes(policy.loyaltyEarn),
    "Explicit review policy required",
  );
  assert(["online", "till"].includes(input.channel), "Invalid channel");
  assert(input.lines.length > 0 && input.lines.length <= 6000, "Invalid basket");
  assert(
    new Set(input.lines.map((l) => l.id)).size === input.lines.length,
    "Duplicate priced unit ID",
  );
  const ids = input.lines.map((l) => l.id);
  const gross = input.lines.map((l) => {
    assert(l.id.length > 0 && ["food", "beverage"].includes(l.kind), "Invalid priced line");
    assert(
      !l.loyaltyDrink || (l.kind === "beverage" && !l.mealDeal && l.cents > 0),
      "Invalid loyalty drink component",
    );
    return money(l.cents, "line price");
  });
  const subtotal = money(sum(gross), "subtotal");
  let delivery = money(input.deliveryCents ?? 0, "delivery");
  const originalDelivery = delivery;
  const tip = money(input.tipCents ?? 0, "tip");
  assert(!input.juror || !input.judge, "Voucher and tab cannot be combined");
  assert(!input.judge || (input.judge.authorised && tip === 0), "Unauthorised tab or tab gratuity");
  assert(!input.juror || input.juror.verified, "Unverified voucher");
  assert(
    !input.juror || input.benefit === "none",
    "Juror funding cannot stack with retail benefits",
  );
  assert(
    !input.judge || policy.allowJudgeRetailBenefits || input.benefit === "none",
    "Tab retail benefits not approved",
  );
  assert(
    !input.judge || !["points", "free-drink"].includes(input.benefit),
    "No loyalty redemption on tabs",
  );
  assert(input.benefit === "points" || !input.pointsToRedeem, "Unexpected points selection");
  assert(
    input.benefit === "none" ||
      ["staff-or-member", "promo", "manual", "points", "free-drink"].includes(input.benefit),
    "Unknown benefit",
  );
  if (input.approvedCourtDelivery) delivery = 0;
  let benefitSource: BenefitSource = "none";
  let pointsSpent = 0,
    freeDrinksUsed = 0;
  let retail = gross.map(() => 0),
    voucher = gross.map(() => 0),
    jurorDiscount = gross.map(() => 0);
  const discountable = gross.map((c, i) =>
    policy.retailDiscountOnDeals || !input.lines[i].mealDeal ? c : 0,
  );
  const eligibleTotal = sum(discountable);
  function reductionValue(r: Reduction) {
    if (r.type === "percent") {
      assert(Number.isFinite(r.value) && r.value >= 0 && r.value <= 100, "Invalid percent");
      return pct(eligibleTotal, r.value);
    }
    if (r.type === "fixed_amount") return Math.min(eligibleTotal, money(r.value, "fixed discount"));
    assert(r.type === "free_delivery", "Invalid reduction type");
    return delivery;
  }
  function applyReduction(r: Reduction, source: typeof benefitSource) {
    const value = reductionValue(r);
    if (r.type === "free_delivery") delivery = 0;
    else retail = allocate(value, discountable, ids);
    if (value > 0) benefitSource = source;
  }
  if (input.benefit === "staff-or-member") {
    assert(input.staff || input.member, "No verified staff/member benefit");
    // Greatest single saving, stable tie-break to staff; no member fixed + staff percent.
    if (
      input.staff &&
      (!input.member || reductionValue(input.staff) >= reductionValue(input.member))
    )
      applyReduction(input.staff, "staff");
    else if (input.member) applyReduction(input.member, "member");
  } else if (input.benefit === "promo") {
    assert(input.promo, "No validated promo");
    applyReduction(input.promo!, "promo");
  } else if (input.benefit === "manual") {
    assert(
      input.channel === "till" &&
        input.manual?.operatorAuthorised &&
        input.manual.reason.trim().length >= 3 &&
        input.manual.type !== "free_delivery",
      "Unauthorised manual discount",
    );
    applyReduction(input.manual!, "manual");
  } else if (input.benefit === "points") {
    assert(input.customer?.verified, "Unverified loyalty account");
    const points = input.pointsToRedeem ?? 0;
    const value = TIERS.get(points);
    assert(
      value !== undefined &&
        money(input.customer!.pointsBalance, "points balance") >= points &&
        value <= eligibleTotal,
      "Reward not fully affordable",
    );
    retail = allocate(value!, discountable, ids);
    pointsSpent = points;
    benefitSource = "points";
  } else if (input.benefit === "free-drink") {
    assert(input.customer?.verified, "Unverified loyalty account");
    const eligible = input.lines
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => l.loyaltyDrink)
      .sort((a, b) => a.l.cents - b.l.cents || (a.l.id < b.l.id ? -1 : a.l.id > b.l.id ? 1 : 0));
    freeDrinksUsed = Math.min(
      eligible.length,
      money(input.customer!.freeDrinks, "free drink balance"),
    );
    assert(freeDrinksUsed > 0, "No eligible free drink reward");
    for (const { i } of eligible.slice(0, freeDrinksUsed)) retail[i] = gross[i];
    benefitSource = "free-drink";
  }
  if (input.juror) {
    const reserved = money(input.juror.reservedCents, "reserved allowance");
    assert(reserved <= subtotal, "Reservation exceeds merchandise");
    assert(
      reserved > 0 || input.juror.priorSettledUse,
      "No settled daily participation or positive reservation",
    );
    if (policy.voucherAllocation === "pro-rata") voucher = allocate(reserved, gross, ids);
    else {
      const kind = policy.voucherAllocation === "food-first" ? "food" : "beverage";
      const first = gross.map((c, i) => (input.lines[i].kind === kind ? c : 0));
      const firstValue = Math.min(reserved, sum(first));
      const a = allocate(firstValue, first, ids);
      const b = allocate(
        reserved - firstValue,
        gross.map((c, i) => (input.lines[i].kind !== kind ? c : 0)),
        ids,
      );
      voucher = a.map((c, i) => c + b[i]);
    }
    const excessFood = gross.map((c, i) =>
      input.lines[i].kind === "food" &&
      (policy.jurorFoodDiscountOnDeals || !input.lines[i].mealDeal)
        ? c - voucher[i]
        : 0,
    );
    jurorDiscount = allocate(pct(sum(excessFood), 10), excessFood, ids);
  }
  const personal = gross.map((c, i) => c - retail[i] - voucher[i] - jurorDiscount[i]);
  assert(
    personal.every((c) => c >= 0),
    "Negative line balance",
  );
  const merchandiseDue = sum(personal);
  const payable = money(merchandiseDue + delivery + tip, "payable");
  if (input.judge)
    assert(
      payable <= money(input.judge.remainingCreditCents, "remaining credit"),
      "Tab credit limit exceeded",
    );
  // Award candidate only; actual award must be after settled payment, exactly once.
  const loyaltyEligible =
    input.customer?.verified && !input.judge && policy.loyaltyEarn === "personal-spend";
  const pointsToAwardOnSettlement = loyaltyEligible ? Math.floor(merchandiseDue / 100) : 0;
  const stampsToAwardOnSettlement = loyaltyEligible
    ? input.lines.filter((l, i) => l.loyaltyDrink && personal[i] === gross[i]).length
    : 0;
  return {
    subtotalCents: subtotal,
    benefitSource: benefitSource as BenefitSource,
    retailDiscountCents: sum(retail),
    deliveryReductionCents: originalDelivery - delivery,
    voucherCents: sum(voucher),
    jurorDiscountCents: sum(jurorDiscount),
    deliveryCents: delivery,
    tipCents: tip,
    customerDueCents: input.judge ? 0 : payable,
    tabChargeCents: input.judge ? payable : 0,
    pointsSpent,
    freeDrinksUsed,
    pointsToAwardOnSettlement,
    stampsToAwardOnSettlement,
    lines: input.lines.map((l, i) => ({
      id: l.id,
      grossCents: gross[i],
      retailDiscountCents: retail[i],
      voucherCents: voucher[i],
      jurorDiscountCents: jurorDiscount[i],
      personalCents: input.judge ? 0 : personal[i],
      tabCents: input.judge ? personal[i] : 0,
    })),
  };
}

/** Proposed reversal for a fully returned priced unit, not a refund/claim transaction.
 * Partial units must be split into immutable original units at order creation. Historic
 * orders without this allocation need manual reconciliation, not retroactive repricing.
 */
export function quoteUnitReversal(line: ReturnType<typeof quoteReviewPrice>["lines"][number]) {
  return {
    customerMerchandiseRefundCents: line.personalCents,
    voucherClaimAdjustmentCents: line.voucherCents,
    tabCreditCents: line.tabCents,
    reversedRetailDiscountCents: line.retailDiscountCents,
    reversedJurorDiscountCents: line.jurorDiscountCents,
  };
}
