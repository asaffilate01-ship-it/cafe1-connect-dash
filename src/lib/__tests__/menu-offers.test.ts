import { describe, expect, it } from "vitest";
import { offerText, promoContext, type PublicOffer } from "../menu-offers";
import { orderMatches } from "../order-finder";

const offer: PublicOffer = {
  code: "LUNCH",
  discount_type: "fixed_amount",
  discount_value: 125,
  min_subtotal_cents: 650,
  first_order_only: true,
  applies_to: "collection",
  expires_at: null,
};
describe("Café promotions", () => {
  it("explains the amount, qualifying spend and restrictions", () => {
    expect(offerText(offer)).toEqual({
      headline: "£1.25 off",
      terms: "Collection only · Spend £6.50 or more · First order only",
    });
    expect(
      offerText({ ...offer, discount_type: "free_delivery", applies_to: "all" }).terms,
    ).toContain("Delivery only");
    expect(offerText({ ...offer, discount_type: "percent", discount_value: 15 }).headline).toBe(
      "15% off",
    );
  });
  it("ties the quote to the subtotal, order type and email", () => {
    const key = promoContext(710, "collection", " A@example.org ");
    expect(key).toBe(promoContext(710, "collection", "a@example.org"));
    expect(key).not.toBe(promoContext(700, "collection", "a@example.org"));
    expect(key).not.toBe(promoContext(710, "delivery", "a@example.org"));
    expect(key).not.toBe(promoContext(710, "collection", "b@example.org"));
  });
});
it("matches ticket numbers exactly and supports multi-word kitchen searches", () => {
  const fields = ["Jury CC", "Café breakfast", "Tea"];
  expect(orderMatches(712, "#712", fields)).toBe(true);
  expect(orderMatches(712, "71", fields)).toBe(false);
  expect(orderMatches(712, "cafe jury", fields)).toBe(true);
  expect(orderMatches(712, "tea magistrates", fields)).toBe(false);
});
