import { hasTwoPortions } from "./cafe-ranges";
import { normaliseMenuSearch as normal } from "./menu-discovery";
import {
  groupModifierOptions,
  validateModifierSelection,
  type ModifierRule,
} from "./modifier-rules";
import { mealCombos } from "./meal-steps";
import type { CartItem } from "./cart";

type Option = ModifierRule & { price_cents: number };

// A suggestion may add an option, never silently replace a selected one.
// Use actual option IDs and prices, including for combined side + drink rows.
export function upgradeOffer(options: Option[], selected: string[] = []) {
  if (selected.length >= 20) return;
  const choices = new Set(selected);
  let cheapest: number | undefined;
  let bundle: number | undefined;
  for (const group of groupModifierOptions(options)) {
    if (group.required || group.max === 0) continue;
    const picked = group.modifiers.filter((m) => choices.has(m.id));
    if (
      (group.single && picked.length) ||
      (group.max !== null && picked.length >= group.max) ||
      picked.some((m) => m.is_exclusive)
    )
      continue;
    const meal = !!mealCombos(group);
    for (const option of group.modifiers) {
      if (
        choices.has(option.id) ||
        (option.is_exclusive && picked.length) ||
        !Number.isSafeInteger(option.price_cents) ||
        option.price_cents <= 0
      )
        continue;
      if (meal) bundle = Math.min(bundle ?? Infinity, option.price_cents);
      else cheapest = Math.min(cheapest ?? Infinity, option.price_cents);
    }
  }
  if (bundle !== undefined) return { meal: true, price: bundle };
  if (cheapest !== undefined) return { meal: false, price: cheapest };
}

export function lineOffer(
  line: CartItem,
  item: { id: string; price_cents: number },
  mods: Option[],
) {
  if (
    !Number.isSafeInteger(line.qty) ||
    line.qty < 1 ||
    !line.kitchen ||
    line.menu_item_id !== item.id ||
    item.price_cents !== line.base_price_cents
  )
    return;
  const ids = line.modifiers.map((m) => m.id);
  if (
    new Set(ids).size !== ids.length ||
    validateModifierSelection(mods, ids).length
  )
    return;
  if (
    line.modifiers.some(
      (m) =>
        !mods.some(
          (option) =>
            option.id === m.id && option.price_cents === m.price_cents,
        ),
    )
  )
    return;
  if (
    line.price_cents !==
    item.price_cents +
      line.modifiers.reduce((total, m) => total + m.price_cents, 0)
  )
    return;
  const offer = upgradeOffer(mods, ids);
  // Only offer an explicit Small → Regular change on a known portion pair.
  // Opening the editor preserves the customer's current choice until confirmed.
  if (!offer?.meal && hasTwoPortions(mods)) {
    const portions = mods.filter(
      (m) => normal(m.group_name ?? "") === "portion",
    );
    const regular = portions.find((m) => normal(m.name) === "regular");
    if (
      regular &&
      Number.isSafeInteger(regular.price_cents) &&
      regular.price_cents > 0 &&
      portions.some((m) => normal(m.name) === "small" && ids.includes(m.id))
    ) {
      return {
        meal: false,
        portion: true,
        price: regular.price_cents,
        total: regular.price_cents * line.qty,
      };
    }
  }
  if (offer) return { ...offer, portion: false, total: offer.price * line.qty };
}
