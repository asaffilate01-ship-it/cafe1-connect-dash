/** Display-only grouping. Catalogue IDs, eligibility, price and modifiers remain server-owned. */
export const CAFE1_RANGES = [
  { id: "classics", label: "Café 1 Classics", description: "Breakfast, British favourites, sandwiches and jackets" },
  { id: "tarka", label: "Tarka Box", description: "Desi breakfast, curries and naan dishes" },
  { id: "paratique", label: "Paratique", description: "Parathas, rolls and omelettes" },
  { id: "souvano", label: "Souvano", description: "Street-food wraps" },
  { id: "icova", label: "Icova", description: "Coffee, chai, matcha and milkshakes" },
  { id: "dulcis", label: "Dulcis", description: "Cakes, bakes and desserts" },
  { id: "moktl", label: "Moktl", description: "Mocktails" },
  { id: "vyta", label: "Vyta Juices", description: "Juices and smoothies" },
  { id: "loadd", label: "Load’d", description: "Plain and loaded fries" },
  { id: "pastarivo", label: "Pastarivo", description: "Pasta and lasagne" },
  { id: "nusara", label: "Nusara", description: "Noodles, Pad Thai and dumplings" },
] as const;

export type Cafe1Range = (typeof CAFE1_RANGES)[number]["id"];

function normalise(value: string): string {
  return value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Conservative compatibility map for existing categories. Exact new category
 * names are preferred. Mixed legacy categories are resolved by item name.
 * Unmapped legacy items remain visible under Classics; never delete them. */
export function cafe1RangeForItem(categoryName: string, itemName: string): Cafe1Range {
  const category = normalise(categoryName);
  const item = normalise(itemName);
  const explicit = CAFE1_RANGES.find(({ label }) => {
    const name = normalise(label);
    return category === name || category.startsWith(name + " ");
  });
  if (explicit) return explicit.id;
  if (category === "desi breakfast" || category === "samosas" || category === "naan rolls") return "tarka";
  if (category === "omelettes" && item === "desi omelette") return "tarka";
  if (category === "omelettes" || category === "parathas") return "paratique";
  if (category === "rolls" && /\b(paratha|krunchy|kebab)\b/.test(item)) return "paratique";
  if (category === "wraps") return "souvano";
  if (category === "chef s specials" && /\bcurry\b/.test(item)) return "tarka";
  if (category === "chef s specials" && /\b(lasagne|lasagna)\b/.test(item)) return "pastarivo";
  if (category === "burgers" && /\bbun kebab\b/.test(item)) return "tarka";
  if (["hot drinks", "speciality tea", "iced coffee", "iced matcha latte", "milkshakes"].includes(category)) return "icova";
  if (category === "drinks" && /\b(mocktails?|mojito)\b/.test(item)) return "moktl";
  if (category === "drinks" && /\b(smoothies?|juice)\b/.test(item)) return "vyta";
  if (category === "desserts") return "dulcis";
  if (category === "chips" || category === "fries") return "loadd";
  if (["pasta", "lasagne"].includes(category)) return "pastarivo";
  if (["noodles", "pad thai", "dumplings"].includes(category)) return "nusara";
  return "classics";
}

/** The same canonical Desi omelette can appear in both requested ranges.
 * Never create a second item or a second stock/price record for this overlap. */
export function cafe1RangesForItem(categoryName: string, itemName: string): Cafe1Range[] {
  const primary = cafe1RangeForItem(categoryName, itemName);
  if ((primary === "tarka" || primary === "paratique") && normalise(itemName) === "desi omelette") {
    return ["tarka", "paratique"];
  }
  return [primary];
}
