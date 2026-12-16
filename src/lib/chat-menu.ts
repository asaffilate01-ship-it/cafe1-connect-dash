import { CAFE_RANGES, type CafeRangeId } from "./cafe-ranges";
import { money } from "./format";
type Site = "cafe1" | "mealdeck";
export type ChatMenu = {
  minimum: number;
  delivery: number;
  free: number | null;
  items: {
    brand: CafeRangeId;
    name: string;
    price: number;
    options: { name: string; price_cents: number }[];
  }[];
};
const normal = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
const findBrand = (v: string) =>
  CAFE_RANGES.find((r) => normal(r.name) === normal(v) || normal(r.id) === normal(v));
export function menuCommand(input: string) {
  const value = input.trim().toLowerCase();
  if (/^(menu|delivery|collection|pickup|dine[ -]in)$/.test(value))
    return { mode: value, page: 1, brand: undefined };
  const m = /^([a-z][a-z '’&-]{1,40})(?: +([1-9]\d?))?$/.exec(value);
  if (!m) return null;
  const brand = findBrand(m[1].replaceAll("’", "'"));
  return brand ? { brand, page: Number(m[2] ?? 1), mode: "menu" } : null;
}
export function menuText(site: Site, input: string, menu: ChatMenu) {
  const cmd = menuCommand(input);
  if (!cmd) return null;
  const { brand, page, mode } = cmd;
  const items = menu.items.filter((i) => site === "cafe1" || i.brand !== "classics");
  const ranges = CAFE_RANGES.filter((b) => items.some((i) => i.brand === b.id));
  const url =
    site === "mealdeck"
      ? "https://mealdeck.co.uk/st-albans"
      : "https://cafe1stalbans.co.uk/menu" + (brand ? "?brand=" + brand.id : "");
  if (!ranges.length) return null;
  const lines = [site === "mealdeck" ? "MealDeck · St Albans" : "Café 1 · St Albans"];
  if (!brand) {
    lines.push("Reply with a brand name to see prices.", ranges.map((r) => r.name).join(" · "));
  } else {
    const selected = items.filter((i) => i.brand === brand.id);
    if (!selected.length) return null;
    lines.push(brand.name + " · guide prices");
    const start = (page - 1) * 6;
    if (start >= selected.length) return "Reply " + brand.name + " for the first page.";
    for (const item of selected.slice(start, start + 6)) {
      lines.push(item.name.slice(0, 80) + " · " + money(item.price));
      const options = item.options.filter((o) => o.price_cents >= 0).slice(0, 3);
      if (options.length)
        lines.push(
          "Choices · " +
            options
              .map(
                (o) =>
                  o.name.slice(0, 42) +
                  (o.price_cents ? " +" + money(o.price_cents) : " (included)"),
              )
              .join(", "),
        );
    }
    if (start + 6 < selected.length)
      lines.push("More dishes · reply " + brand.name + " " + (page + 1));
  }
  if (menu.minimum > 0) lines.push("Minimum order " + money(menu.minimum));
  if (mode === "menu" || mode === "delivery")
    lines.push(
      "Delivery " +
        money(menu.delivery) +
        (menu.free && menu.free > 0 ? " · free from " + money(menu.free) : "") +
        " subject to address.",
    );
  lines.push(
    "Check allergens, choices and final total before paying. No order has been placed.",
    url,
  );
  return lines.join("\n");
}
