import test from "node:test";
import assert from "node:assert/strict";
import { quoteReviewPrice, quoteUnitReversal } from "../src/lib/court-pricing.ts";
const policy = Object.freeze({
  voucherAllocation: "food-first",
  retailDiscountOnDeals: false,
  jurorFoodDiscountOnDeals: true,
  loyaltyEarn: "personal-spend",
  allowJudgeRetailBenefits: false,
});
const food = (cents, id = "f", mealDeal = false) => ({ id, kind: "food", cents, mealDeal });
const drink = (cents, id = "d", loyaltyDrink = false) => ({
  id,
  kind: "beverage",
  cents,
  loyaltyDrink,
});
const juror = (reservedCents, priorSettledUse = false) => ({
  reservedCents,
  verified: true,
  priorSettledUse,
});
const verifiedCustomer = { verified: true, pointsBalance: 200, freeDrinks: 2 };
const base = (lines, overrides = {}) => ({
  channel: "online",
  lines,
  benefit: "none",
  ...overrides,
});
const price = (lines, extra = {}, p = policy) => quoteReviewPrice(base(lines, extra), p);
const result = (q) => [
  q.voucherCents,
  q.jurorDiscountCents,
  q.retailDiscountCents,
  q.customerDueCents,
  q.tabChargeCents,
];
const pct = (value) => ({ type: "percent", value });
const fixed = (value) => ({ type: "fixed_amount", value });
const freeDelivery = { type: "free_delivery", value: 0 };
const row = (name, lines, extra, expected, p = policy) =>
  test(name, () => assert.deepEqual(result(price(lines, extra, p)), expected));
row(
  "public small deal with included drink at £5.71",
  [food(571, "deal", true), drink(0)],
  {},
  [0, 0, 0, 571, 0],
);
row(
  "juror exact small deal £5.71",
  [food(571, "deal", true), drink(0)],
  { juror: juror(571) },
  [571, 0, 0, 0, 0],
);
row(
  "juror £6 deal — £0.29 food excess, £0.03 discount",
  [food(600, "deal", true), drink(0)],
  { juror: juror(571) },
  [571, 3, 0, 26, 0],
);
row("same day first £4 purchase", [food(400)], { juror: juror(400) }, [400, 0, 0, 0, 0]);
row(
  "same day second £3 purchase with £1.71 balance",
  [food(300)],
  { juror: juror(171, true) },
  [171, 13, 0, 116, 0],
);
row(
  "same day third food purchase with exhausted allowance",
  [food(500)],
  { juror: juror(0, true) },
  [0, 50, 0, 450, 0],
);
row("authorised extended day £12.17", [food(1300)], { juror: juror(1217) }, [1217, 8, 0, 75, 0]);
row(
  "food fully voucher funded, drink shortfall gets no discount",
  [food(500), drink(300)],
  { juror: juror(571) },
  [571, 0, 0, 229, 0],
);
row(
  "food £8 drinks £2, food-first",
  [food(800), drink(200)],
  { juror: juror(571) },
  [571, 23, 0, 406, 0],
);
row(
  "food £8 drinks £2, drink-first",
  [food(800), drink(200)],
  { juror: juror(571) },
  [571, 43, 0, 386, 0],
  { ...policy, voucherAllocation: "drink-first" },
);
row(
  "food £8 drinks £2, pro-rata",
  [food(800), drink(200)],
  { juror: juror(571) },
  [571, 34, 0, 395, 0],
  { ...policy, voucherAllocation: "pro-rata" },
);
row("beverage-only shortfall", [drink(800)], { juror: juror(571) }, [571, 0, 0, 229, 0]);
row("no voucher: ID-only food purchase pays normal price", [food(600)], {}, [0, 0, 0, 600, 0]);
row(
  "voucher excludes delivery and tip",
  [food(571)],
  { juror: juror(571), deliveryCents: 150, tipCents: 50 },
  [571, 0, 0, 200, 0],
);
row(
  "court delivery approved fee removed separately",
  [food(571)],
  { juror: juror(571), deliveryCents: 150, approvedCourtDelivery: true },
  [571, 0, 0, 0, 0],
);
row(
  "judge £9 tab, no personal payment",
  [food(900)],
  { judge: { authorised: true, remainingCreditCents: 1000 } },
  [0, 0, 0, 0, 900],
);
row(
  "staff 10% on £10",
  [food(1000)],
  { benefit: "staff-or-member", staff: pct(10) },
  [0, 0, 100, 900, 0],
);
row(
  "staff 10% and member £2 — one larger discount",
  [food(1000)],
  { benefit: "staff-or-member", staff: pct(10), member: fixed(200) },
  [0, 0, 200, 800, 0],
);
row(
  "staff 10% and member 15% — one larger discount",
  [food(1000)],
  { benefit: "staff-or-member", staff: pct(10), member: pct(15) },
  [0, 0, 150, 850, 0],
);
row(
  "promo £3 on £10 — staff and loyalty not added",
  [food(1000)],
  { benefit: "promo", promo: fixed(300), staff: pct(10), customer: verifiedCustomer },
  [0, 0, 300, 700, 0],
);
row(
  "protected meal deal, promo only on normal side",
  [food(600, "deal", true), food(200, "side")],
  { benefit: "promo", promo: pct(10) },
  [0, 0, 20, 780, 0],
);
row(
  "owner alternative allows deal reduction",
  [food(600, "deal", true)],
  { benefit: "promo", promo: pct(10) },
  [0, 0, 60, 540, 0],
  { ...policy, retailDiscountOnDeals: true },
);
row(
  "owner alternative excludes deal from juror excess benefit",
  [food(600, "deal", true)],
  { juror: juror(571) },
  [571, 0, 0, 29, 0],
  { ...policy, jurorFoodDiscountOnDeals: false },
);
row(
  "fixed promo capped at eligible goods, never delivery",
  [food(200)],
  { benefit: "promo", promo: fixed(900), deliveryCents: 150 },
  [0, 0, 200, 150, 0],
);
row(
  "free delivery promotion never discounts merchandise",
  [food(800)],
  { benefit: "promo", promo: freeDelivery, deliveryCents: 150 },
  [0, 0, 0, 800, 0],
);
row(
  "50 points on £8",
  [food(800)],
  { benefit: "points", pointsToRedeem: 50, customer: verifiedCustomer },
  [0, 0, 250, 550, 0],
);
row(
  "100 points on £8",
  [food(800)],
  { benefit: "points", pointsToRedeem: 100, customer: verifiedCustomer },
  [0, 0, 600, 200, 0],
);
row(
  "200 points on £15",
  [food(1500)],
  { benefit: "points", pointsToRedeem: 200, customer: verifiedCustomer },
  [0, 0, 1300, 200, 0],
);
row(
  "two free drinks cheapest base prices; no upgrade credit",
  [drink(200, "c1", true), drink(300, "c2", true), drink(400, "c3", true), drink(50, "upgrade")],
  { benefit: "free-drink", customer: verifiedCustomer },
  [0, 0, 500, 450, 0],
);
row(
  "authorised till manual reduction with reason",
  [food(1000)],
  {
    channel: "till",
    benefit: "manual",
    manual: { ...pct(10), operatorAuthorised: true, reason: "Service recovery" },
  },
  [0, 0, 100, 900, 0],
);
test("staff/member attribution excludes the losing source; stable tie", () => {
  assert.equal(
    price([food(1000)], { benefit: "staff-or-member", staff: pct(10), member: fixed(200) })
      .benefitSource,
    "member",
  );
  assert.equal(
    price([food(1000)], { benefit: "staff-or-member", staff: pct(10), member: fixed(100) })
      .benefitSource,
    "staff",
  );
});
test("free delivery comparison includes the actual fee only", () => {
  const q = price([food(1000)], {
    benefit: "staff-or-member",
    staff: pct(10),
    member: freeDelivery,
    deliveryCents: 200,
  });
  assert.equal(q.benefitSource, "member");
  assert.equal(q.deliveryReductionCents, 200);
  assert.equal(q.retailDiscountCents, 0);
});
const rejects = (name, lines, extra, regex) =>
  test(name, () => assert.throws(() => price(lines, extra), regex));
rejects(
  "voucher plus judge tab blocked",
  [food(800)],
  { juror: juror(571), judge: { authorised: true, remainingCreditCents: 1000 } },
  /cannot be combined/,
);
rejects(
  "unverified voucher blocked",
  [food(800)],
  { juror: { ...juror(571), verified: false } },
  /Unverified/,
);
rejects(
  "zero reservation without prior settled use blocked",
  [food(800)],
  { juror: juror(0) },
  /No settled/,
);
rejects(
  "voucher cannot use tip/delivery as eligible goods",
  [food(500)],
  { juror: juror(571), deliveryCents: 150 },
  /exceeds merchandise/,
);
for (const benefit of ["staff-or-member", "promo", "manual", "points", "free-drink"])
  rejects(
    `juror + ${benefit} rejected`,
    [food(800)],
    { juror: juror(571), benefit },
    /cannot stack/,
  );
rejects(
  "tab insufficient credit",
  [food(800)],
  { judge: { authorised: true, remainingCreditCents: 500 } },
  /credit limit/,
);
rejects(
  "tab zero credit fails closed",
  [food(1)],
  { judge: { authorised: true, remainingCreditCents: 0 } },
  /credit limit/,
);
rejects(
  "inactive tab blocked",
  [food(800)],
  { judge: { authorised: false, remainingCreditCents: 1000 } },
  /Unauthorised tab/,
);
rejects(
  "tab tip blocked",
  [food(800)],
  { judge: { authorised: true, remainingCreditCents: 1000 }, tipCents: 10 },
  /gratuity/,
);
rejects(
  "tab loyalty blocked",
  [food(800)],
  {
    judge: { authorised: true, remainingCreditCents: 1000 },
    benefit: "points",
    pointsToRedeem: 50,
    customer: verifiedCustomer,
  },
  /not approved/,
);
rejects(
  "unverified loyalty rejected",
  [food(800)],
  { benefit: "points", pointsToRedeem: 50, customer: { ...verifiedCustomer, verified: false } },
  /Unverified/,
);
rejects(
  "points reward cannot be clipped after spending full tier",
  [food(200)],
  { benefit: "points", pointsToRedeem: 50, customer: verifiedCustomer },
  /not fully affordable/,
);
rejects(
  "insufficient points blocked",
  [food(800)],
  { benefit: "points", pointsToRedeem: 50, customer: { ...verifiedCustomer, pointsBalance: 49 } },
  /not fully affordable/,
);
rejects(
  "included drink cannot become a free-drink reward",
  [food(571, "deal", true), drink(0, "included", true)],
  { benefit: "free-drink", customer: verifiedCustomer },
  /Invalid loyalty drink/,
);
rejects(
  "online manual discount blocked",
  [food(800)],
  {
    benefit: "manual",
    manual: { ...pct(10), operatorAuthorised: true, reason: "Service recovery" },
  },
  /Unauthorised manual/,
);
rejects(
  "till manual without permission blocked",
  [food(800)],
  {
    channel: "till",
    benefit: "manual",
    manual: { ...pct(10), operatorAuthorised: false, reason: "Service recovery" },
  },
  /Unauthorised manual/,
);
rejects(
  "till manual without reason blocked",
  [food(800)],
  {
    channel: "till",
    benefit: "manual",
    manual: { ...pct(10), operatorAuthorised: true, reason: " " },
  },
  /Unauthorised manual/,
);
rejects("duplicate priced unit blocked", [food(200), food(500)], {}, /Duplicate/);
rejects("negative price blocked", [food(-1)], {}, /Invalid line/);
rejects("non-integer pence blocked", [food(0.5)], {}, /Invalid line/);
rejects(
  "invalid discount rate blocked",
  [food(800)],
  { benefit: "promo", promo: pct(120) },
  /Invalid percent/,
);
test("loyalty earns on personal merchandise only; paid drink stamp; no claim or fee earning", () => {
  const q = price([food(571), drink(300, "coffee", true)], {
    juror: juror(571),
    customer: verifiedCustomer,
    deliveryCents: 100,
    tipCents: 50,
  });
  assert.equal(q.pointsToAwardOnSettlement, 3);
  assert.equal(q.stampsToAwardOnSettlement, 1);
});
test("free drinks do not earn stamps, paid drinks do", () => {
  const q = price([drink(200, "c1", true), drink(300, "c2", true), drink(400, "c3", true)], {
    benefit: "free-drink",
    customer: verifiedCustomer,
  });
  assert.equal(q.freeDrinksUsed, 2);
  assert.equal(q.stampsToAwardOnSettlement, 1);
  assert.equal(q.pointsToAwardOnSettlement, 4);
});
test("judge tab never earns points or stamps before settlement", () => {
  const q = price([drink(300, "c", true)], {
    judge: { authorised: true, remainingCreditCents: 1000 },
    customer: verifiedCustomer,
  });
  assert.equal(q.pointsToAwardOnSettlement, 0);
  assert.equal(q.stampsToAwardOnSettlement, 0);
});
test("original tender split governs refund — £5 food + £3 drink", () => {
  const q = price([food(500), drink(300)], { juror: juror(571) });
  assert.deepEqual(quoteUnitReversal(q.lines[0]), {
    customerMerchandiseRefundCents: 0,
    voucherClaimAdjustmentCents: 500,
    tabCreditCents: 0,
    reversedRetailDiscountCents: 0,
    reversedJurorDiscountCents: 0,
  });
  assert.deepEqual(quoteUnitReversal(q.lines[1]), {
    customerMerchandiseRefundCents: 229,
    voucherClaimAdjustmentCents: 71,
    tabCreditCents: 0,
    reversedRetailDiscountCents: 0,
    reversedJurorDiscountCents: 0,
  });
});
test("tab refund is an account credit, not cash", () => {
  const q = price([food(900)], { judge: { authorised: true, remainingCreditCents: 1000 } });
  assert.equal(quoteUnitReversal(q.lines[0]).tabCreditCents, 900);
  assert.equal(quoteUnitReversal(q.lines[0]).customerMerchandiseRefundCents, 0);
});
test("channel parity on 1,800 synthetic mixed baskets; conservation and no drink discount", () => {
  let count = 0;
  for (const allocation of ["food-first", "drink-first", "pro-rata"])
    for (let f = 0; f <= 900; f += 100)
      for (let d = 0; d <= 500; d += 100)
        for (const r of [0, 1, 99, 300, 571, 1217, 50, 125, 400, 800]) {
          const lines = [food(f, "f"), drink(d, "d")];
          const v = Math.min(r, f + d);
          const input = {
            lines,
            benefit: "none",
            juror: juror(v, true),
            customer: verifiedCustomer,
          };
          const p = { ...policy, voucherAllocation: allocation };
          const a = quoteReviewPrice({ ...input, channel: "online" }, p);
          const b = quoteReviewPrice({ ...input, channel: "till" }, p);
          assert.deepEqual(a, b);
          assert.equal(
            a.subtotalCents,
            a.voucherCents +
              a.jurorDiscountCents +
              a.retailDiscountCents +
              a.customerDueCents +
              a.tabChargeCents,
          );
          assert.equal(a.lines[1].jurorDiscountCents, 0);
          assert.ok(a.lines.every((l) => l.personalCents >= 0));
          assert.equal(a.voucherCents, v);
          count++;
        }
  assert.equal(count, 1800);
});
test("rounding and allocation are independent of input order", () => {
  const lines = [food(101, "b"), food(101, "a"), drink(101, "c")];
  const p = { ...policy, voucherAllocation: "pro-rata" };
  const a = price(lines, { juror: juror(100) }, p);
  const b = price([...lines].reverse(), { juror: juror(100) }, p);
  assert.deepEqual(
    [...a.lines].sort((x, y) => x.id.localeCompare(y.id)),
    [...b.lines].sort((x, y) => x.id.localeCompare(y.id)),
  );
  assert.equal(a.voucherCents, 100);
});
