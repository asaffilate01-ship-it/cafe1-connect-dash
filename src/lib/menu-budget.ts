import { groupModifierOptions, type ModifierRule } from "./modifier-rules";

type Priced = ModifierRule & { price_cents: number };

// Discovery only. Checkout continues to validate the customer's exact selections.
export function startingPrice(base: number, mods: Priced[]): number | null {
  if (
    !Number.isSafeInteger(base) ||
    base <= 0 ||
    mods.some((m) => !Number.isSafeInteger(m.price_cents) || m.price_cents < 0)
  )
    return null;
  let price = base,
    required = 0;
  for (const group of groupModifierOptions(mods)) {
    if (!group.min) continue;
    required += group.min;
    if (
      required > 20 ||
      (group.single && group.min > 1) ||
      (group.max !== null && group.max < group.min)
    )
      return null;
    const options = group.modifiers
      .filter((m) => group.min === 1 || !m.is_exclusive)
      .sort((a, b) => a.price_cents - b.price_cents);
    if (options.length < group.min) return null;
    for (const option of options.slice(0, group.min))
      price += option.price_cents;
  }
  return price;
}

// Parse only explicit price expressions. Never infer a diet or an allergen
// from a free-text query and never send the text off the device.
export function menuBudget(query: string) {
  const match =
    /(?:^|\s)(under|up to|below)\s*£?\s*(\d{1,3})(?:\.(\d{1,2}))?(?=\s|$)/i.exec(
      query,
    );
  if (!match) return { text: query };
  const inclusive = match[1].toLowerCase() === "up to";
  const amount =
    Number(match[2]) * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  return {
    text: query.replace(match[0], " ").trim(),
    limit: amount - (inclusive ? 0 : 1),
    amount,
    inclusive,
  };
}
