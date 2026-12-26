import { describe, it, expect } from "vitest";
import { findDishes, priceLabel } from "../../../customer-app/menu-finder";
import { dishPath } from "../../../customer-app/dish-link";

const items = [
  {
    name: "Roll",
    category: "Breakfast",
    description: "Egg",
    id: "one",
    price: 300,
    starting_price: 350,
  },
  {
    name: "Roll",
    category: "Breakfast",
    description: "Café chicken",
    id: "two",
    price: 450,
    starting_price: 500,
  },
  { name: "Roll", category: "Lunch", id: "three", price: 250, starting_price: null },
  { name: "Tea", category: "Drinks", id: "four", price: 150 },
];
describe("native menu finder", () => {
  it("finds the right duplicate and opens by identifier", () => {
    const matches = findDishes(items, "cafe roll");
    expect(matches).toHaveLength(1);
    expect(dishPath(matches[0])).toBe("/menu?dishId=two");
    expect(findDishes(items, "roll")).toHaveLength(3);
  });
  it("uses required choices in price filters and distinguishes old catalogue data", () => {
    expect(findDishes(items, "under £5")).toEqual([items[0]]);
    expect(findDishes(items, "roll up to £5")).toEqual(items.slice(0, 2));
    expect(priceLabel(items[1])).toBe("From £5.00");
    expect(priceLabel(items[2])).toBe("Check options");
    expect(priceLabel(items[3])).toBe("Base £1.50");
  });
});
