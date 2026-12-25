import { expect, it } from "vitest";
import { sectionFor, availableSections, parseSection } from "./menu-sections";
import {
  groupModifierOptions,
  validateModifierSelection,
} from "./modifier-rules";
import { mealSteps } from "./meal-steps";
import { reviewFile } from "./meal-review";
const mealDrafts = ["Pasta", "Noodles", "Curry"].map((name) => ({
  name,
  groups: (name === "Curry"
    ? ["Protein", "Side", "Extras"]
    : ["Base", "Sauce", "Protein", "Extras"]
  ).map((name) => ({ name, options: ["A", "B"] })),
}));
it("only accepts draft data with distinct choices and no live fields", () => {
  const file = {
    status: "private review",
    currency: "GBP",
    drafts: mealDrafts,
    review: {},
  };
  expect(reviewFile.safeParse(file).success).toBe(true);
  expect(reviewFile.safeParse({ ...file, active: true }).success).toBe(false);
  expect(
    reviewFile.safeParse({ ...file, drafts: [mealDrafts[0], mealDrafts[0]] })
      .success,
  ).toBe(false);
  expect(
    reviewFile.safeParse({
      ...file,
      drafts: [{ ...mealDrafts[0], groups: mealDrafts[0].groups.slice(1) }],
    }).success,
  ).toBe(false);
});

it.each([
  ["Cafe 1 Classics", "Chicken pasta", "pasta"],
  ["Cafe 1 Classics", "Lentil (Daal) Curry and Rice", "curry"],
  ["Cafe 1 Classics", "Veg Lasagne", "pasta"],
  ["Desi", "Full Desi Breakfast", "breakfast"],
  ["Panini", "Chicken Curry", "panini"],
  ["Toasties", "Cheese & Onion", "toasties"],
  ["Nusara @ Café 1", "Special", "noodles"],
  ["Hot Drinks", "Tea", "drinks"],
  ["Soft Drinks", "Can", "drinks"],
  ["Desserts", "Cake", "desserts"],
  ["Wraps", "Curry chicken", "wraps"],
])("routes %s / %s by food", (cat, dish, section) =>
  expect(sectionFor(cat, dish)).toBe(section),
);

it("shows each available category once without introducing a draft", () => {
  expect(
    availableSections([
      { section: "desserts" },
      { section: "drinks" },
      { section: "drinks" },
    ]),
  ).toEqual(["drinks", "desserts"]);
  expect(parseSection("__proto__")).toBeUndefined();
});

for (const draft of mealDrafts) {
  it(
    "requires all " +
      draft.name +
      " choices in recipe order and keeps extras optional",
    () => {
      const mods = draft.groups.flatMap((g) =>
        g.options.map((name) => ({
          name,
          id: g.name + "-" + name,
          group_name: g.name,
          group_type: g.name === "Extras" ? "multi" : "single",
          required: g.name !== "Extras",
        })),
      );
      const groups = groupModifierOptions([...mods].reverse());
      const steps = mealSteps(groups);
      expect(steps.map((g) => g.name)).toEqual(
        draft.name === "Curry"
          ? ["Protein", "Side"]
          : ["Base", "Sauce", "Protein"],
      );
      const ids = steps.map((g) => g.modifiers[0].id);
      expect(validateModifierSelection(mods, ids)).toEqual([]);
      expect(validateModifierSelection(mods, ids.slice(1))).toHaveLength(1);
      expect(
        validateModifierSelection(mods, [...ids, steps[0].modifiers[1].id]),
      ).toHaveLength(1);
      expect(mealSteps(groups.filter((g) => g.name !== "Protein"))).toEqual([]);
    },
  );
}
