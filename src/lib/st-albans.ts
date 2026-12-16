// Keep the sites independent. Calendar is for England and Wales, updated annually.
const closed = new Set(
  "01-01 03-26 03-29 05-03 05-31 08-30 12-27 12-28".split(" "),
);
export function serviceWindow(at: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const part = (key: string) => parts.find((p) => p.type === key)?.value ?? "";
  const day = part("month") + "-" + part("day");
  return (
    part("year") === "2027" &&
    day >= "01-04" &&
    !closed.has(day) &&
    !["Sat", "Sun"].includes(part("weekday")) &&
    +part("hour") >= 9 &&
    +part("hour") < 16
  );
}
export function commissionPence(s: {
  source: string;
  status: string;
  received: number;
  delivery: number;
  cardFee: number;
}) {
  if (
    ![s.received, s.delivery, s.cardFee].every(
      (v) => Number.isSafeInteger(v) && v >= 0 && v <= 100000000,
    )
  )
    throw Error("Verify settlement amounts in pence");
  if (s.source !== "mealdeck" || s.status !== "delivered") return 0;
  return Math.round(
    (Math.max(0, s.received - s.delivery - s.cardFee) * 15) / 100,
  );
}
type RecipeLine = { qty: number; cup: boolean; recipe: Record<string, number> };
export function consumption(lines: RecipeLine[]) {
  const stock = new Map<string, number>();
  function add(sku: string, value: number) {
    if (!sku.trim() || !Number.isFinite(value) || value <= 0)
      throw Error("Invalid stock usage");
    stock.set(sku, (stock.get(sku) ?? 0) + value);
  }
  if (lines.length) add("cutlery-set", 1);
  for (const line of lines) {
    if (!Number.isSafeInteger(line.qty) || line.qty <= 0)
      throw Error("Check quantity");
    if (line.cup) {
      add("cup", line.qty);
      add("lid", line.qty);
    }
    for (const [sku, units] of Object.entries(line.recipe)) {
      if (["cutlery-set", "cup", "lid"].includes(sku))
        throw Error("Packaging already allocated");
      add(sku, units * line.qty);
    }
  }
  return stock;
}
export function attendanceReview(
  metres: number,
  accuracy: number,
  minutes: number,
  onShift: boolean,
) {
  if (![metres, accuracy, minutes].every((v) => Number.isFinite(v) && v >= 0))
    return "manual";
  if (onShift && metres - accuracy > 50) return "review departure";
  if (!onShift && metres + accuracy <= 10 && minutes >= 10)
    return "review arrival";
  if (metres - accuracy > 30) return "outside";
  return "no change";
}
