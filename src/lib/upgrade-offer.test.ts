import { describe, expect, it } from "vitest";
import { lineOffer, upgradeOffer } from "./upgrade-offer";
import type { CartItem } from "./cart";

const salad = {
  id: "s",
  name: "Salad",
  group_name: "Extras",
  group_type: "multi",
  required: false,
  price_cents: 95,
};
const meal = {
  ...salad,
  id: "a",
  name: "Chips & Tea",
  group_name: "Make it a meal",
  group_type: "single",
  price_cents: 250,
};
const crisp = { ...meal, id: "b", name: "Crisps & Water", price_cents: 200 };
const item = { id: "sandwich", price_cents: 395 };
const line: CartItem = {
  kitchen: "classics",
  id: "line",
  menu_item_id: item.id,
  name: "Lunch",
  base_price_cents: 395,
  qty: 2,
  price_cents: 490,
  modifiers: [salad],
};

describe("Extras and meal quotes", () => {
  it("quotes the cheapest complete meal, then other available extras", () => {
    expect(upgradeOffer([salad, meal, crisp])).toEqual({
      meal: true,
      price: 200,
    });
    expect(upgradeOffer([salad, meal, crisp], ["a"])).toEqual({
      meal: false,
      price: 95,
    });
    expect(upgradeOffer([salad, meal, crisp], ["s", "a"])).toBeUndefined();
  });
  it("excludes required groups, invalid prices and options that replace an existing choice", () => {
    for (const fields of [
      { required: true },
      { min_selections: 1 },
      { price_cents: 0 },
      { price_cents: -10 },
      { price_cents: NaN },
      { max_selections: 0 },
    ]) {
      expect(upgradeOffer([{ ...salad, ...fields }])).toBeUndefined();
    }
    const side = { ...salad, id: "other" };
    expect(
      upgradeOffer([{ ...salad, is_exclusive: true }, side], ["s"]),
    ).toBeUndefined();
    expect(
      upgradeOffer([{ ...salad, is_exclusive: true }, side], ["other"]),
    ).toBeUndefined();
    expect(
      upgradeOffer(
        [salad, side].map((m) => ({ ...m, max_selections: 1 })),
        ["s"],
      ),
    ).toBeUndefined();
  });
  it("uses the full preparation quantity and omits stale products, modifiers and invalid lines", () => {
    const options = [salad, meal, crisp];
    expect(lineOffer(line, item, options)).toEqual({
      meal: true,
      price: 200,
      total: 400,
      portion: false,
    });
    expect(
      lineOffer(line, { ...item, id: "duplicate-name" }, options),
    ).toBeUndefined();
    expect(
      lineOffer(line, { ...item, price_cents: 400 }, options),
    ).toBeUndefined();
    expect(lineOffer(line, item, [meal])).toBeUndefined();
    expect(
      lineOffer(line, item, [{ ...salad, price_cents: 90 }, meal]),
    ).toBeUndefined();
    expect(
      lineOffer({ ...line, price_cents: 395 }, item, options),
    ).toBeUndefined();
    expect(
      lineOffer({ ...line, kitchen: undefined }, item, options),
    ).toBeUndefined();
    expect(lineOffer({ ...line, qty: 0 }, item, options)).toBeUndefined();
  });
});

it("quotes a priced size change only for an eligible smaller portion", () => {
  const small = {
    ...salad,
    id: "sm",
    name: "Small",
    price_cents: 0,
    required: true,
    group_type: "single",
    group_name: "Portion",
    max_selections: 1,
  };
  const regular = { ...small, id: "reg", name: "Regular", price_cents: 100 };
  const sizes = [small, regular];
  expect(
    lineOffer(
      { ...line, modifiers: [small], price_cents: item.price_cents },
      item,
      sizes,
    ),
  ).toMatchObject({ portion: true, total: 200 });
  expect(
    lineOffer(
      { ...line, modifiers: [regular], price_cents: item.price_cents + 100 },
      item,
      sizes,
    ),
  ).toBeUndefined();
});
