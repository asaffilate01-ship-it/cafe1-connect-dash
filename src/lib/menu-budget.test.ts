import { describe, expect, it } from "vitest";
import { menuBudget, startingPrice } from "./menu-budget";

const required = {
  id: "a",
  name: "A",
  group_name: "Base",
  group_type: "single",
  required: true,
  price_cents: 75,
};

describe("menu budget", () => {
  it("keeps the rest of a typed search and distinguishes inclusive limits", () => {
    expect(menuBudget("Chicken under £6.50")).toMatchObject({
      text: "Chicken",
      limit: 649,
    });
    expect(menuBudget("UP TO £6.5 pasta")).toMatchObject({
      text: "pasta",
      limit: 650,
    });
    expect(menuBudget("below 5")).toMatchObject({ text: "", limit: 499 });
  });
  it("does not guess a dietary filter or interpret incomplete amounts", () => {
    for (const text of [
      "Milk free",
      "under £4.899",
      "£4",
      "under £",
      "under -2",
      "7 up",
    ])
      expect(menuBudget(text)).toEqual({ text });
  });
  it("includes the cheapest valid choice for every required group, excluding extras", () => {
    expect(
      startingPrice(400, [
        required,
        { ...required, id: "b", price_cents: 60 },
        { ...required, id: "s", group_name: "Side", price_cents: 45 },
        { ...required, id: "d", group_name: "Extras", required: false },
      ]),
    ).toBe(505);
  });
  it("counts required multi-select groups without combining exclusive choices", () => {
    const one = { ...required, group_type: "multi", min_selections: 2 };
    expect(
      startingPrice(400, [
        one,
        { ...one, id: "b", price_cents: 65 },
        { ...one, id: "c", is_exclusive: true, price_cents: 0 },
      ]),
    ).toBe(540);
    expect(startingPrice(400, [one])).toBeNull();
  });
  it("does not quote invalid catalogues", () => {
    expect(startingPrice(0, [])).toBeNull();
    expect(startingPrice(400, [{ ...required, price_cents: -5 }])).toBeNull();
    expect(startingPrice(400, [{ ...required, min_selections: 2 }])).toBeNull();
  });
});
