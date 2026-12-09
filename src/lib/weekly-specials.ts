import { cafe1RangeForItem } from "./cafe1-ranges";
import { normaliseMenuSearch } from "./menu-discovery";

/** Merchandising only: never use this schedule as a sale/eligibility gate. */
export const WEEKLY_SPECIALS = [
  { day: "Monday", title: "Pastarivo Day", description: "Mac & cheese, lasagne and pasta" },
  { day: "Tuesday", title: "Nusara Day", description: "Noodles, Pad Thai and dumplings" },
  { day: "Wednesday", title: "Street Food Day", description: "Wraps, loaded fries, naan kebabs and paratha rolls" },
  { day: "Thursday", title: "Tarka Box Curry Day", description: "Chicken, meat, paneer and vegetable curries" },
  { day: "Friday", title: "Café 1 Classics Day", description: "Fish & chips, chicken pie and traditional favourites" },
] as const;

export type WeeklySpecial = (typeof WEEKLY_SPECIALS)[number];

export function weeklySpecialAt(date: Date): WeeklySpecial | null {
  if (!Number.isFinite(date.getTime())) return null;
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
  }).format(date);
  return WEEKLY_SPECIALS.find((entry) => entry.day === day) ?? null;
}

/** Match only active public catalogue lines supplied by the caller. These
 * compatibility rules support the old category names until canonical daily
 * merchandising assignments are managed via the catalogue. */
export function matchesWeeklySpecial(
  special: WeeklySpecial | null,
  category: string,
  name: string,
): boolean {
  if (!special) return false;
  const cat = normaliseMenuSearch(category);
  const dish = normaliseMenuSearch(name);
  const range = cafe1RangeForItem(category, name);
  switch (special.day) {
    case "Monday":
      return range === "pastarivo" ||
        (cat === "chef s specials" && /\b(pasta|lasagne|lasagna|mac(?:aroni)? (?:n |and )?cheese)\b/.test(dish)) ||
        (cat === "mac and cheese" || cat === "mac cheese");
    case "Tuesday":
      return range === "nusara";
    case "Wednesday":
      return range === "souvano" ||
        (range === "loadd" && /\b(loaded|cheesy)\b/.test(dish)) ||
        (range === "paratique" && /\broll\b/.test(dish)) ||
        cat === "naan rolls" ||
        /\b(bun kebab|naan kebab|naan tikka|naan paneer)\b/.test(dish);
    case "Thursday":
      return range === "tarka" && /\b(curry|curries|chana|daal|dal|dhal|aloo palak)\b/.test(dish) &&
        !/\b(breakfast|omelette|paratha|samosa|roll)\b/.test(dish);
    case "Friday":
      return range === "classics" && /\b(fish (?:and )?chips|chicken pie|shepherd s pie|shepherds pie|cheese flan)\b/.test(dish);
  }
}
