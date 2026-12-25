import type { ModifierGroup, ModifierRule } from "./modifier-rules";
import { normaliseMenuSearch } from "./menu-discovery";

export type Step = "Base" | "Sauce" | "Protein" | "Side";
export function stepFor(name: string): Step | undefined {
  const key = normaliseMenuSearch(name).replace(
    /^(choose |select |pick )?(a |your )?/,
    "",
  );
  if (/^(pasta |noodle |noodles )?base$/.test(key)) return "Base";
  if (/^(pasta |noodle |noodles )?sauce$/.test(key)) return "Sauce";
  if (/^(curry |pasta |noodle |noodles )?protein$/.test(key)) return "Protein";
  if (/^(curry side|side|accompaniment|served with|rice or bread)$/.test(key))
    return "Side";
}

// Only guide a complete, mandatory one-of-each recipe. Keep all ordinary
// modifiers and all optional upgrades available at review.
export function mealSteps<T extends ModifierRule>(groups: ModifierGroup<T>[]) {
  const required = groups.filter((g) => g.single && g.min === 1 && g.max === 1);
  const order: Step[] = required.some((g) => stepFor(g.name) === "Base")
    ? ["Base", "Sauce", "Protein"]
    : ["Protein", "Side"];
  const steps: ModifierGroup<T>[] = [];
  for (const stage of order) {
    const choices = required.filter((g) => stepFor(g.name) === stage);
    if (choices.length !== 1) return [];
    steps.push(choices[0]);
  }
  return steps;
}
