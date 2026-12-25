import { normaliseMenuSearch as normal } from "./menu-discovery";
import { sectionFor } from "./menu-sections";

// For display only. Product IDs, modifiers, ingredients and pricing always come
// from the catalogue. Explicit categories disambiguate short duplicate names.
export const dishPrints = [
  ["english", "desi", "omelette", "sausage", "beans", "hash"],
  ["mac", "rice", "naan", "flatbread", "creamy", "wok"],
  ["baguette", "shawarma", "beefBurger", "chickenBurger", "nuggets", "loaded"],
  ["pasty", "quiche", "potato", "pie", "jamun", "pudding"],
  ["tea", "latte", "cappuccino", "iced", "matcha", "lassi"],
  ["cola", "orange", "water", "pink", "chocolate", "cooler"],
] as const;

export const extraPrints = [
  ["tomatoes", "fish", "mushrooms", "fried", "scrambled"],
  ["boiled", "rashers", "butter", "beanToast", "cheeseToast"],
  ["spread", "jam", "marmalade", "espresso", "cocoa"],
  ["eggSandwich", "tunaSandwich", "chickenWrap", "chickenSalad", "chana"],
  ["sprinkle", "croissant", "crisps", "energy", "berry"],
] as const;

export function dishArt(category: string, name: string) {
  const n = normal(name);
  const c = normal(category);
  const label = c + " " + n;
  const section = sectionFor(category, name);
  if (
    section === "drinks" ||
    /\b(latte|matcha|chai|lassi|coffee|cola|lemonade|milkshake|mocktail|mojito|water|tea|juice)\b/.test(
      n,
    )
  ) {
    if (/hot chocolate/.test(n)) return "cocoa";
    if (/espresso|americano/.test(n)) return "espresso";
    if (/red bull|monster|energy/.test(n) && !/mojito|mocktail/.test(n))
      return "energy";
    if (/strawberry/.test(n) && /mocktail|mojito/.test(label)) return "berry";
    if (/matcha/.test(label)) return "matcha";
    if (/lassi/.test(label)) return "lassi";
    if (/milkshake|shakes?\b/.test(label))
      return /strawberry|berry/.test(n)
        ? "pink"
        : /choc|oreo|snickers|biscoff|kinder|aero|twix|kitkat/.test(n)
          ? "chocolate"
          : "lassi";
    if (/cooler|mocktail|mojito|lemonade/.test(label)) return "cooler";
    if (/iced|ice tea|frappe/.test(n)) return "iced";
    if (/latte|mocha/.test(n)) return "latte";
    if (/cappuccino|flat white/.test(n)) return "cappuccino";
    if (/\b(tea|chai)\b/.test(n)) return "tea";
    if (/water/.test(n)) return "water";
    if (/juice|smoothie/.test(label)) return "juice";
    if (/fanta|miranda|mirinda/.test(n)) return "orange";
    if (/cola|coke|can\b|bull|monster|sprite|7up|soft drinks/.test(label))
      return "cola";
    return "drinks";
  }
  if (section === "sandwiches") {
    if (/egg/.test(n)) return "eggSandwich";
    if (/tuna/.test(n)) return "tunaSandwich";
  }
  if (section === "wraps" && /chicken/.test(n) && !/shawarma/.test(n))
    return "chickenWrap";
  if (section === "salads" && /chicken/.test(n)) return "chickenSalad";
  if (/baguette/.test(label)) return "baguette";
  if (/\b(panini|toasties?|sandwiches|wraps)\b/.test(c))
    return section === "wraps" && /shawarma|donner|doner/.test(n)
      ? "shawarma"
      : section;
  if (/\b(mac|macaroni) (and )?cheese\b/.test(n)) return "mac";
  if (/sprinkle/.test(n)) return "sprinkle";
  if (/croissant/.test(label)) return "croissant";
  if (/crisps?\b/.test(n)) return "crisps";
  if (/desi breakfast/.test(label) && /omelette.*chana|full desi/.test(n))
    return "desi";
  if (/chana|chickpea/.test(n)) return "chana";
  if (/grilled tomato/.test(n)) return "tomatoes";
  if (/fish fingers?/.test(n) && !n.includes("chips")) return "fish";
  if (/mushroom/.test(n)) return "mushrooms";
  if (/fried egg/.test(n)) return "fried";
  if (/scrambled/.test(n)) return "scrambled";
  if (/boiled/.test(n)) return "boiled";
  if (/rashers?/.test(n)) return "rashers";
  if (/beans on toast/.test(n)) return "beanToast";
  if (/cheese on toast/.test(n)) return "cheeseToast";
  if (/chocolate spread/.test(n)) return "spread";
  if (/\bjam\b/.test(n)) return "jam";
  if (/marmalade/.test(n)) return "marmalade";
  if (/butter/.test(n) && /toast/.test(label)) return "butter";
  if (/gulab|jamun/.test(n)) return "jamun";
  if (/kheer|rice pudding/.test(n)) return "pudding";
  if (/pasty|pasties/.test(label)) return "pasty";
  if (/flan|quiche/.test(n)) return "quiche";
  if (/jacket|baked potato/.test(label)) return "potato";
  if (/shepherd|cottage pie/.test(n)) return "pie";
  if (/naan/.test(n) && !n.includes("curry")) return "naan";
  if (/^(plain |basmati |steamed )?rice$/.test(n)) return "rice";
  if (/paratha/.test(n) && !n.includes("curry")) return "flatbread";
  if (/omelette|omelet\b/.test(label)) return "omelette";
  if (/desi breakfast/.test(label)) return "desi";
  if (
    /english breakfast|full english|mega breakfast|breakfast special/.test(
      label,
    )
  )
    return "english";
  if (/hash brown/.test(n)) return "hash";
  if (/sausage/.test(n) && !n.includes("roll")) return "sausage";
  if (n === "beans") return "beans";
  if (/nuggets/.test(n)) return "nuggets";
  if (/loaded|cheesy chips/.test(label)) return "loaded";
  if (/samosa/.test(n)) return "snacks";
  if (/chips|fries/.test(n)) return "sides";
  if (section === "burgers")
    return /chicken/.test(n)
      ? "chickenBurger"
      : /beef|double/.test(n)
        ? "beefBurger"
        : "burgers";
  if (section === "noodles" && /wok|stir fry|chow mein|bowl/.test(n))
    return "wok";
  if (section === "pasta" && /chicken|creamy/.test(n)) return "creamy";
  if (/toast\b|eggs?\b/.test(label)) return "breakfast";
  return section;
}
