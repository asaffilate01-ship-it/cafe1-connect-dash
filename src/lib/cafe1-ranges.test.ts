import { describe, expect, it } from "vitest";
import { CAFE1_RANGES, cafe1RangeForItem, cafe1RangesForItem } from "./cafe1-ranges";

describe("Café 1 display-only ranges", () => {
  it("uses eleven unique range ids", () => {
    expect(CAFE1_RANGES).toHaveLength(11);
    expect(new Set(CAFE1_RANGES.map((range) => range.id)).size).toBe(11);
  });
  it.each([
    ["Breakfast", "Breakfast Special", "classics"],
    ["Chef's Specials", "Chicken Curry and Rice", "tarka"],
    ["Chef's Specials", "Veg lasagne", "pastarivo"],
    ["Chef's Specials", "Cheese Flan", "classics"],
    ["Parathas", "Aloo paratha", "paratique"],
    ["Wraps", "Chicken", "souvano"],
    ["Hot Drinks", "Latte", "icova"],
    ["Desserts", "Milk Cake", "dulcis"],
    ["Drinks", "Strawberry mocktail", "moktl"],
    ["Drinks", "Orange juice", "vyta"],
    ["Chips", "Plain chips", "loadd"],
    ["Nusara @ Café 1", "Pad Thai", "nusara"],
    ["Unclassified", "Legacy item", "classics"],
  ] as const)("maps %s / %s without changing catalogue data", (category, name, range) => {
    expect(cafe1RangeForItem(category, name)).toBe(range);
  });
});

it("allows Desi omelette in both ranges with one canonical item", () => {
  expect(cafe1RangesForItem("Omelettes", "Desi Omelette")).toEqual(["tarka", "paratique"]);
  expect(cafe1RangeForItem("Drinks", "Red bull mojito")).toBe("moktl");
});
