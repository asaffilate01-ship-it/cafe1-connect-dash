import type { ModifierGroup, ModifierRule } from "./modifier-rules";
import { normaliseMenuSearch } from "./menu-discovery";

export type Step = "Type" | "Base" | "Sauce" | "Protein" | "Side";
export function stepFor(name: string): Step | undefined {
  const key = normaliseMenuSearch(name).replace(
    /^(choose |select |pick )?(a |your )?/,
    "",
  );
  if (/^(pasta |noodle |noodles )?type$/.test(key)) return "Type";
  if (/^(pasta |noodle |noodles )?base$/.test(key)) return "Base";
  if (/^(pasta |noodle |noodles )?sauce$/.test(key)) return "Sauce";
  if (/^(curry |pasta |noodle |noodles )?protein$/.test(key)) return "Protein";
  if (/^(curry side|side|accompaniment|served with|rice or bread)$/.test(key))
    return "Side";
}

// Only guide a complete, mandatory one-of-each recipe. Keep all ordinary
// modifiers and all optional upgrades available at review.
export function mealSteps<T extends ModifierRule>(
  groups: ModifierGroup<T>[],
  dish = "",
) {
  const required = groups.filter((g) => g.single && g.min === 1 && g.max === 1);
  const has = (step: Step) => required.some((g) => stepFor(g.name) === step);
  if (has("Type") && has("Base")) return [];
  const order: Step[] =
    has("Type") || has("Base")
      ? [has("Type") ? "Type" : "Base", "Sauce", "Protein"]
      : normaliseMenuSearch(dish) === "chicken curry" && !has("Protein")
        ? ["Side"]
        : ["Protein", "Side"];
  const steps: ModifierGroup<T>[] = [];
  for (const stage of order) {
    const choices = required.filter((g) => stepFor(g.name) === stage);
    if (choices.length !== 1) return [];
    steps.push(choices[0]);
  }
  return steps;
}

// A combination is a single priced modifier. Only split the display of a
// fully recognised group. Never mix IDs or infer the price of a missing pair.
export function mealCombos<T extends ModifierRule & { price_cents: number }>(
  group: ModifierGroup<T>,
) {
  if (
    normaliseMenuSearch(group.name) !== "make it a meal" ||
    !group.single ||
    group.required ||
    group.max !== 1
  )
    return;
  const sides = new Map<
    string,
    { price: number; drinks: { option: T; label: string }[] }
  >();
  for (const option of group.modifiers) {
    const match = /^(chips|crisps?)\s*&\s*(.+)$/i.exec(option.name.trim());
    if (!match || option.price_cents <= 0) return;
    const name = match[1].toLowerCase() === "chips" ? "Chips" : "Crisps";
    const side = sides.get(name) ?? { price: option.price_cents, drinks: [] };
    if (
      side.price !== option.price_cents ||
      side.drinks.some(
        (d) => normaliseMenuSearch(d.label) === normaliseMenuSearch(match[2]),
      )
    )
      return;
    side.drinks.push({ option, label: match[2] });
    sides.set(name, side);
  }
  if (!sides.size) return;
  return [...sides]
    .map(([name, side]) => ({ name, ...side }))
    .sort((a, b) => a.price - b.price);
}
