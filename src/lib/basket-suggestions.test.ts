import { it, expect } from "vitest";
import { suggestions } from "./basket-suggestions";
import { dishArt } from "./dish-art";
import { reviewFile } from "./meal-review";
import { groupModifierOptions } from "./modifier-rules";
import { mealSteps } from "./meal-steps";
import { sectionFor, type Section } from "./menu-sections";

const product = (id: string, section: Section, price_cents: number) => ({
  id,
  name: id,
  category_id: section,
  section,
  price_cents,
});
const menu = [
  product("Main", "breakfast", 400),
  product("Water", "drinks", 100),
  product("Tea", "drinks", 150),
  product("Chips", "sides", 200),
  product("Cake", "desserts", 180),
];
const meal = {
  name: "Chips & Water",
  id: "bundle",
  item_id: "Main",
  category_id: null,
  group_name: "Make it a meal",
  group_type: "single",
  price_cents: 250,
  required: false,
};
const entry = (id: string, ...selected: string[]) => ({ id, selected });

it("adapts to existing courses and bundled drink and side IDs", () => {
  const suggest = (...entries: ReturnType<typeof entry>[]) =>
    suggestions(entries, menu, [meal]).map((o) => o.item.id);
  expect(suggest(entry("Main"))).toEqual(["Tea", "Chips", "Cake"]);
  expect(suggest(entry("Main", "bundle"))).toEqual(["Cake"]);
  expect(suggest(entry("Main"), entry("Tea"))).toEqual(["Chips", "Cake"]);
  expect(suggest(entry("Tea"))).toEqual([]);
  expect(suggest(entry("Main", "bundle"), entry("Cake"))).toEqual([]);
  expect(suggest(entry("retired"))).toEqual([]);
});
it("ignores private and unavailable products and includes compulsory charges", () => {
  const result = suggestions(
    [entry("Main")],
    [
      ...menu,
      { ...product("Staff", "drinks", 1), juror_menu: true },
      product("Missing", "sides", 0),
    ],
    [
      {
        ...meal,
        group_name: "Size",
        item_id: "Tea",
        required: true,
        price_cents: 50,
      },
    ],
  );
  expect(result[0].price).toBe(200);
  expect(result.map((o) => o.item.id)).toEqual(["Tea", "Chips", "Cake"]);
});
it("uses category-specific art even for duplicate names", () => {
  expect(dishArt("Toasties", "Cheese")).toBe("toasties");
  expect(dishArt("Panini", "Cheese")).toBe("panini");
  expect(dishArt("Pasta", "Mac & cheese")).toBe("mac");
  expect(sectionFor("Specials", "Mac & cheese")).toBe("pasta");
  expect(dishArt("Curries", "Chicken curry")).toBe("curry");
  expect(dishArt("Hot drinks", "Tea")).toBe("tea");
});
it("validates the standalone dish, mandatory side and exact bowl choice counts", () => {
  const groups = ["Type", "Sauce", "Protein"].map((name, i) => ({
    name,
    options: Array.from({ length: [2, 3, 5][i] }, (_, k) => name + " " + k),
  }));
  const side = { name: "Side", options: ["Rice", "Naan", "Paratha"] };
  const valid = (name: string, groups: (typeof side)[]) =>
    reviewFile.safeParse({
      status: "private review",
      currency: "GBP",
      review: {},
      drafts: [{ name, groups }],
    }).success;
  for (const name of ["Pasta bowl", "Noodle bowl"]) {
    expect(valid(name, groups)).toBe(true);
    for (const i of [0, 1, 2])
      expect(
        valid(
          name,
          groups.map((g, k) =>
            k === i ? { ...g, options: g.options.slice(1) } : g,
          ),
        ),
      ).toBe(false);
  }
  expect(valid("Mac & cheese", [])).toBe(true);
  expect(valid("Mac & cheese", [side])).toBe(false);
  expect(valid("Chicken curry", [side])).toBe(true);
  expect(
    valid("Chicken curry", [{ ...side, options: ["Rice", "Naan", "Other"] }]),
  ).toBe(false);
  const ordered = (dish: string, stage: (typeof side)[]) =>
    mealSteps(
      groupModifierOptions(
        stage
          .flatMap((g) =>
            g.options.map((name) => ({
              name,
              id: name,
              group_name: g.name,
              group_type: "single",
              required: true,
            })),
          )
          .reverse(),
      ),
      dish,
    ).map((g) => g.name);
  expect(ordered("Chicken curry", [side])).toEqual(["Side"]);
  expect(ordered("Noodle bowl", groups)).toEqual(["Type", "Sauce", "Protein"]);
});
it.each([
  ["Toast", "Beans on toast", "beanToast"],
  ["Toast", "Strawberry jam", "jam"],
  ["Extras", "Fried egg", "fried"],
  ["Extras", "Fish fingers", "fish"],
  ["Desserts", "Sprinkle cake", "sprinkle"],
  ["Snacks", "Crisps", "crisps"],
  ["Side", "Naan", "naan"],
  ["Side", "Paratha", "flatbread"],
  ["Side", "Rice", "rice"],
  ["Curry", "Chana", "chana"],
])("uses a specific illustration for %s / %s", (cat, item, art) =>
  expect(dishArt(cat, item)).toBe(art),
);
