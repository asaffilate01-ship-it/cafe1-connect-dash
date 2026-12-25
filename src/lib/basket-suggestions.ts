import type { PublicMenu } from "./public-menu";
import type { CartItem } from "./cart";
import { lineOffer } from "./upgrade-offer";
import type { Section } from "./menu-sections";
import { startingPrice } from "./menu-budget";
import { groupModifierOptions, type ModifierRule } from "./modifier-rules";
import { mealCombos, stepFor } from "./meal-steps";
import { normaliseMenuSearch } from "./menu-discovery";

type Product = {
  id: string;
  name: string;
  section: Section;
  price_cents: number;
  category_id: string | null;
  juror_menu?: boolean;
  is_veg?: boolean | null;
};
type Option = ModifierRule & {
  price_cents: number;
  item_id: string | null;
  category_id: string | null;
};
type Entry = { id: string; selected: string[] };

export function optionsForProduct<T extends Option>(item: Product, mods: T[]) {
  return mods.filter((m) =>
    m.item_id
      ? m.item_id === item.id
      : !!item.category_id && m.category_id === item.category_id,
  );
}

// One suggestion per missing course, using only the current public catalogue.
// An included side or drink counts even when sold as one modifier ID.
export function suggestions<T extends Product>(
  entries: Entry[],
  items: T[],
  mods: Option[],
) {
  const products = new Map(
    items.filter((i) => !i.juror_menu).map((i) => [i.id, i]),
  );
  const present = new Set<Section>();
  let vegetarian = true;
  if (!entries.length) return [];
  for (const entry of entries) {
    const product = products.get(entry.id);
    if (!product) return [];
    present.add(product.section);
    if (!product.is_veg) vegetarian = false;
    for (const group of groupModifierOptions(
      optionsForProduct(product, mods),
    )) {
      if (!group.modifiers.some((m) => entry.selected.includes(m.id))) continue;
      if (mealCombos(group)) {
        present.add("sides");
        present.add("drinks");
      }
      if (stepFor(group.name) === "Side") present.add("sides");
      if (
        /^(included |choose (a |your )?)?drinks?$/.test(
          normaliseMenuSearch(group.name),
        )
      )
        present.add("drinks");
    }
  }
  const main = [...present].some(
    (s) => !["drinks", "sides", "desserts", "snacks"].includes(s),
  );
  const wanted: Section[] = main
    ? ["drinks", "sides", "desserts"]
    : present.has("desserts") || present.has("snacks") || present.has("sides")
      ? ["drinks"]
      : [];
  return wanted
    .filter((s) => !present.has(s))
    .flatMap((section) => {
      const offers = [];
      for (const item of products.values()) {
        if (item.section !== section || (vegetarian && !item.is_veg)) continue;
        const choices = optionsForProduct(item, mods);
        const price = startingPrice(item.price_cents, choices);
        if (price === null) continue;
        const hot =
          section === "drinks" &&
          /\b(tea|coffee|chai|latte|cappuccino)\b/.test(
            normaliseMenuSearch(item.name),
          );
        const priority =
          section === "drinks" && present.has("breakfast") && !hot ? 1 : 0;
        offers.push({ item, price, priority, custom: choices.length > 0 });
      }
      return offers
        .sort((a, b) => a.priority - b.priority || a.price - b.price)
        .slice(0, 1);
    });
}

export function checkoutOffers(lines: CartItem[], menu: PublicMenu) {
  if (menu.unavailable || lines.some((l) => !l.kitchen)) return [];
  const missing = suggestions(
    lines.map((l) => ({
      id: l.menu_item_id,
      selected: l.modifiers.map((m) => m.id),
    })),
    menu.items,
    menu.mods,
  );
  const offers = lines
    .flatMap((line) => {
      const item = menu.items.find(
        (i) => i.id === line.menu_item_id && !i.juror_menu,
      );
      if (!item) return [];
      const quote = lineOffer(line, item, optionsForProduct(item, menu.mods));
      if (!quote) return [];
      return [
        {
          item,
          line,
          price: quote.total,
          custom: !quote.portion,
          meal: quote.meal,
          portion: quote.portion,
        },
      ];
    })
    .sort((a, b) => Number(b.meal) - Number(a.meal) || a.price - b.price);
  const best = offers[0];
  const additions = missing
    .filter((o) => !best?.meal || o.item.section === "desserts")
    .map((o) => ({ ...o, line: undefined, meal: false, portion: false }));
  return [...offers.slice(0, 1), ...additions].slice(0, 3);
}
