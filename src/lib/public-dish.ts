export const ST_ALBANS_SITE = "cafe1000-0000-4000-8000-000000000001";

export function publicDish(name: string) {
  const n = name.trim().toLowerCase();
  if (n === "breakfast special" || n === "paratha, chickpeas and desi omelette")
    return null;
  if (n === "mega breakfast") return "Full English Breakfast";
  if (n === "paratha, desi omelette and chana (chickpeas)")
    return "Full Desi Breakfast";
  return name;
}
