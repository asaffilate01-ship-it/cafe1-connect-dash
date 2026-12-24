import { describe, expect, it } from "vitest";
import {
  CAFE_RANGES,
  cafeRangeFor,
  hasTwoPortions,
  isValueMealDeal,
  parseCafeRange,
} from "./cafe-ranges";

const choice = (name: string, group_name: string, price_cents = 0) => ({
  name,
  group_name,
  price_cents,
  group_type: "single",
  required: true,
  min_selections: 1,
  max_selections: 1,
});

describe("Café 1 ranges", () => {
  it("provides unique, validated range IDs", () => {
    expect(CAFE_RANGES).toHaveLength(15);
    expect(new Set(CAFE_RANGES.map((range) => range.id)).size).toBe(15);
    expect(parseCafeRange("paratique")).toBe("paratique");
    expect(parseCafeRange("unrecognised")).toBeUndefined();
  });
  it("maps explicit brands and conservative legacy categories", () => {
    expect(cafeRangeFor("Nusara @ Café 1", "House special")).toBe("nusara");
    expect(cafeRangeFor("Drinks", "Mango juice")).toBe("vyta");
    expect(cafeRangeFor("Chef's Specials", "Meat lasagne")).toBe("pastarivo");
    expect(cafeRangeFor("Sandwiches", "Chicken mayo")).toBe("classics");
  });
  it("requires exactly two real portion choices and a £0 small surcharge", () => {
    const small = choice("Small", "Portion");
    const regular = choice("Regular", "Portion", 150);
    expect(hasTwoPortions([small, regular])).toBe(true);
    expect(hasTwoPortions([small])).toBe(false);
    expect(hasTwoPortions([small, { ...regular, required: false }])).toBe(
      false,
    );
  });
  it("only advertises real <=£6 deals with included water or squash", () => {
    const drinks = [
      choice("Water", "Included drink"),
      choice("Squash", "Included drink"),
    ];
    expect(isValueMealDeal(571, drinks)).toBe(true);
    expect(isValueMealDeal(600, drinks)).toBe(true);
    expect(isValueMealDeal(601, drinks)).toBe(false);
    expect(isValueMealDeal(571, [drinks[0]])).toBe(false);
    expect(
      isValueMealDeal(571, [drinks[0], { ...drinks[1], price_cents: 100 }]),
    ).toBe(false);
    expect(
      isValueMealDeal(571, [...drinks, choice("Mandatory extra", "Side", 100)]),
    ).toBe(false);
    expect(
      isValueMealDeal(571, [
        ...drinks,
        choice("Small", "Portion"),
        choice("Regular", "Portion", 150),
      ]),
    ).toBe(true);
  });
});
