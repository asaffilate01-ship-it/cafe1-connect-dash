export const normalise = (value) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function priceLabel(item) {
  if (item.starting_price === null) return "Check options";
  if (Number.isSafeInteger(item.starting_price))
    return "From £" + (item.starting_price / 100).toFixed(2);
  return "Base £" + (item.price / 100).toFixed(2);
}

export function findDishes(items, query) {
  const match = /(?:^|\s)(under|up to|below)\s*£?\s*(\d{1,3})(?:\.(\d{1,2}))?(?=\s|$)/i.exec(query);
  const limit = match
    ? Number(match[2]) * 100 +
      Number((match[3] ?? "").padEnd(2, "0")) -
      (match[1].toLowerCase() === "up to" ? 0 : 1)
    : undefined;
  const text = normalise(match ? query.replace(match[0], " ") : query);
  const words = text.split(" ");
  const found = items.filter((item) => {
    if (
      limit !== undefined &&
      (!Number.isSafeInteger(item.starting_price) || item.starting_price > limit)
    )
      return false;
    const haystack = normalise([item.name, item.category, item.description].join(" "));
    return words.every((word) => haystack.includes(word));
  });
  if (text)
    found.sort(
      (a, b) =>
        Number(normalise(b.name).startsWith(text)) - Number(normalise(a.name).startsWith(text)),
    );
  return found;
}
