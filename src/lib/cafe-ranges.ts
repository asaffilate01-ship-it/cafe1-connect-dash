/** St Albans storefront navigation. This is presentation, not a price catalogue. */
export const CAFE_RANGES = [
  {
    id: "classics",
    name: "Café 1 Classics",
    detail: "Café favourites & everyday lunches",
    colour: "bg-red-900 text-white",
    categories: ["Cafe 1 Classics"],
  },

  { id:"taconelle",name:"Taconelle",detail:"French tacos",colour:"bg-rose-900 text-white",categories:["French tacos"] },
  {
    id: "paratique",
    name: "Paratique",
    detail: "Parathas, rolls & omelettes",
    colour: "bg-amber-950 text-amber-50",
    categories: ["Parathas", "Desi Breakfast", "Rolls"],
  },
  {
    id: "tarka-box",
    name: "Tarka Box",
    detail: "Curries & South Asian favourites",
    colour: "bg-orange-950 text-orange-50",
    categories: ["Curries", "Samosas", "Naan Rolls"],
  },
  {
    id: "souvano",
    name: "Souvano",
    detail: "Grills, kebabs & wraps",
    colour: "bg-stone-800 text-stone-50",
    categories: ["Grill & Kebabs", "Wraps"],
  },
  {
    id: "loadd",
    name: "Load'd",
    detail: "Chips & loaded fries",
    colour: "bg-yellow-200 text-yellow-950",
    categories: ["Chips", "Loaded Fries"],
  },
  {
    id: "skorch",
    name: "Skorch",
    detail: "Burgers",
    colour: "bg-stone-950 text-white",
    categories: ["Burgers"],
  },
  {
    id: "dulcis",
    name: "Dulcis",
    detail: "Cakes & desserts",
    colour: "bg-pink-100 text-pink-950",
    categories: ["Cakes", "Desserts"],
  },
  {
    id: "tarvo",
    name: "Tavo Chicken",
    detail: "Chicken favourites",
    colour: "bg-red-950 text-red-50",
    categories: ["Tavo", "Tarvo", "Chicken", "Nuggets"],
  },
  {
    id: "icova",
    name: "Icova",
    detail: "Coffee, chai, matcha & shakes",
    colour: "bg-emerald-950 text-emerald-50",
    categories: [
      "Hot Drinks",
      "Iced Coffee",
      "Iced Matcha Latte",
      "Speciality Tea",
      "Milkshakes",
    ],
  },
  {
    id: "moktl",
    name: "Moktl",
    detail: "Mocktails",
    colour: "bg-fuchsia-950 text-fuchsia-50",
    categories: ["Mocktails"],
  },
  {
    id: "vyta",
    name: "Vyta",
    detail: "Juices & smoothies",
    colour: "bg-lime-200 text-lime-950",
    categories: ["Juices", "Smoothies"],
  },
  {
    id: "pastarivo",
    name: "Pastarivo",
    detail: "Pasta & lasagne",
    colour: "bg-green-950 text-green-50",
    categories: ["Pasta", "Cold Pasta Pot", "Lasagne"],
  },
  {
    id: "nusara",
    name: "Nusara",
    detail: "Noodles & Asian favourites",
    colour: "bg-indigo-950 text-indigo-50",
    categories: ["Noodles", "Pad Thai", "Dumplings"],
  },
  {
    id: "rise-n-griddle",
    name: "Rise n Griddle",
    detail: "All-day breakfast",
    colour: "bg-sky-100 text-sky-950",
    categories: [
      "Breakfast",
      "Omelettes",
      "Toast",
      "Savoury (English) Muffins",
    ],
  },
] as const;

export type CafeRangeId = (typeof CAFE_RANGES)[number]["id"];
export const DULCIS_CAKES_URL = "https://dulciscakes.com/";

const normal = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function rangeLabel(range: (typeof CAFE_RANGES)[number]) {
  return range.id === "classics" ? range.name : `${range.name} @ Café 1`;
}

export function parseCafeRange(value: unknown): CafeRangeId | undefined {
  return CAFE_RANGES.find((range) => range.id === value)?.id;
}

/** An explicitly branded category wins. Conservative legacy mapping keeps the
 * existing items accessible in one basket without changing their prices/IDs. */
export function cafeRangeFor(category: string, itemName: string): CafeRangeId {
  const cat = normal(category);
  const item = normal(itemName);
  if(cat==="breakfast"||cat==="desi"&&item.includes("omelette")&&item.includes("chana"))return "classics";
  if(cat==="desi")return item.includes("samosa")?"tarka-box":"paratique";
  if(cat==="iced drinks")return "icova";
  for (const range of CAFE_RANGES) {
    const brand = normal(range.name);
    if (cat === brand || cat.startsWith(brand + " ")) return range.id;
  }
  if (cat === "drinks") {
    if (/\bmocktail\b|\bmojito\b/.test(item)) return "moktl";
    if (/\bjuice\b|\bsmoothie\b/.test(item)) return "vyta";
  }
  if (cat === "chef s specials") {
    if (/\bpasta\b|\blasagne\b|\blasagna\b|\bmacaroni\b/.test(item))
      return "pastarivo";
    if (/\bcurry\b|\bbiryani\b|\bdaal\b|\bdal\b/.test(item)) return "tarka-box";
    if (/\bnoodles\b|\bpad thai\b|\bdumplings\b/.test(item)) return "nusara";
  }
  return (
    CAFE_RANGES.find((range) =>
      range.categories.some((group) => normal(group) === cat),
    )?.id ?? "classics"
  );
}

type Option = {
  name: string;
  group_name: string | null;
  group_type: string | null;
  required: boolean | null;
  min_selections?: number | null;
  max_selections?: number | null;
  price_cents: number;
};
export function hasTwoPortions(options: Option[]): boolean {
  const sizes = options.filter(
    (option) => normal(option.group_name ?? "") === "portion",
  );
  return (
    sizes.length === 2 &&
    sizes.every(
      (size) =>
        size.group_type === "single" &&
        size.required &&
        size.max_selections === 1,
    ) &&
    sizes.some(
      (size) => normal(size.name) === "small" && size.price_cents === 0,
    ) &&
    sizes.some(
      (size) => normal(size.name) === "regular" && size.price_cents >= 0,
    )
  );
}

/** No advertised deal unless there is an authoritative priced item with a
 * required included choice of water or squash. Upgrades are priced separately. */
export function isValueMealDeal(price: number, options: Option[]): boolean {
  const drinks = options.filter(
    (option) => normal(option.group_name ?? "") === "included drink",
  );
  return (
    Number.isSafeInteger(price) &&
    price > 0 &&
    price <= 600 &&
    drinks.length === 2 &&
    drinks.every(
      (drink) =>
        drink.group_type === "single" &&
        drink.required &&
        drink.max_selections === 1 &&
        drink.price_cents === 0,
    ) &&
    drinks.some((drink) => normal(drink.name) === "water") &&
    drinks.some((drink) => normal(drink.name) === "squash") &&
    options
      .filter(
        (option) =>
          !drinks.includes(option) &&
          (option.required || (option.min_selections ?? 0) > 0),
      )
      .every(
        (option) =>
          option.price_cents === 0 ||
          (hasTwoPortions(options) &&
            normal(option.group_name ?? "") === "portion"),
      )
  );
}
