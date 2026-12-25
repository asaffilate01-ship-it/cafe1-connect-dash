import { normaliseMenuSearch as normal } from "./menu-discovery";
import { CAFE_RANGES, type CafeRangeId } from "./cafe-ranges";

// These labels are for browsing only. Preserve each item's original category_id
// for modifier scope, till exports and server pricing.
export const sections = {
  breakfast: "Breakfast",
  pasta: "Pasta",
  curry: "Curry",
  noodles: "Noodles",
  wraps: "Wraps",
  panini: "Panini",
  sandwiches: "Sandwiches",
  toasties: "Toasties",
  parathas: "Parathas",
  burgers: "Burgers",
  grill: "Grill & kebabs",
  chicken: "Chicken",
  classics: "Café favourites",
  salads: "Salads",
  kids: "Kids’ meals",
  sides: "Sides & dips",
  snacks: "Snacks",
  drinks: "Drinks",
  desserts: "Desserts",
} as const;
export type Section = keyof typeof sections;
export const sectionIds = Object.keys(sections) as Section[];
export function parseSection(value: unknown) {
  return sectionIds.find((id) => id === value);
}

// Original branded URLs and previously installed app versions still work.
export const legacySections: Partial<Record<CafeRangeId, Section>> = {
  paratique: "parathas",
  "tarka-box": "curry",
  souvano: "wraps",
  taconelle: "wraps",
  loadd: "sides",
  skorch: "burgers",
  dulcis: "desserts",
  tarvo: "chicken",
  icova: "drinks",
  moktl: "drinks",
  vyta: "drinks",
  pastarivo: "pasta",
  nusara: "noodles",
  "rise-n-griddle": "breakfast",
};

export function sectionFor(category: string, name: string): Section {
  const c = normal(category);
  const legacy = CAFE_RANGES.find(
    (r) => c === normal(r.name) || c.startsWith(normal(r.name) + " "),
  );
  if (legacy && legacySections[legacy.id]) return legacySections[legacy.id]!;
  // Check specific categories before fillings (e.g. a chicken curry panini).
  if (
    /\b(drinks?|tea|coffee|milkshakes?|mocktails?|smoothies|juices?|matcha|beverages?)\b/.test(
      c,
    )
  )
    return "drinks";
  if (/\b(desserts?|cakes?|pastries|croissants?|ice cream|puddings?)\b/.test(c))
    return "desserts";
  if (/^kids?\b/.test(c)) return "kids";
  if (/^panin/.test(c)) return "panini";
  if (/^toastie/.test(c)) return "toasties";
  if (/^sandwich/.test(c)) return "sandwiches";
  if (/\b(wraps?|rolls?|tacos?)\b/.test(c)) return "wraps";
  if (/burgers?|hot dogs?/.test(c)) return "burgers";
  if (/grill|kebab/.test(c)) return "grill";
  if (/^salads?$/.test(c)) return "salads";
  if (/^snacks?/.test(c)) return "snacks";
  if (/chips|fries|samosa|sides|dips|sauces|dumplings/.test(c)) return "sides";
  if (/breakfast|omelette|muffins?|^toast$/.test(c)) return "breakfast";
  if (/chicken|nuggets/.test(c)) return "chicken";
  const dish = c + " " + normal(name);
  if (/\b(noodles?|pad thai|ramen|udon|chow mein)\b/.test(dish))
    return "noodles";
  if (/\b(mac cheese|mac and cheese|macaroni cheese|pasta|lasagn[ae]|penne|fusilli|spaghetti|macaroni)\b/.test(dish))
    return "pasta";
  if (/\b(curry|curries|biryani|daal|dal)\b/.test(dish)) return "curry";
  if (/\bsamosas?\b/.test(dish)) return "sides";
  if (/\bbreakfast\b/.test(dish)) return "breakfast";
  if (/\bparathas?\b/.test(dish)) return "parathas";
  return "classics";
}

export function availableSections(items: readonly { section: Section }[]) {
  const present = new Set(items.map((item) => item.section));
  return sectionIds.filter((id) => present.has(id));
}
