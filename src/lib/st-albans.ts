// England & Wales, https://www.gov.uk/bank-holidays. Review annually.
// Unknown years stay closed. The database can add exceptional closures.
const holidays = new Set([
  ...[
    "01-01",
    "04-03",
    "04-06",
    "05-04",
    "05-25",
    "08-31",
    "12-25",
    "12-28",
  ].map((day) => "2026-" + day),
  ...[
    "01-01",
    "03-26",
    "03-29",
    "05-03",
    "05-31",
    "08-30",
    "12-27",
    "12-28",
  ].map((day) => "2027-" + day),
  ...[
    "01-03",
    "04-14",
    "04-17",
    "05-01",
    "05-29",
    "08-28",
    "12-25",
    "12-26",
  ].map((day) => "2028-" + day),
  ...[
    "01-01",
    "03-30",
    "04-02",
    "05-07",
    "05-28",
    "08-27",
    "12-25",
    "12-26",
  ].map((day) => "2029-" + day),
]);
const uk = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
// Calendar arithmetic uses UTC fields on a wall clock, never the device zone.
function londonParts(at: Date) {
  return Object.fromEntries(
    uk.formatToParts(at).map((x) => [x.type, x.value]),
  );
}
function wallTime(p: ReturnType<typeof londonParts>) {
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute));
}
export function londonClock(at: Date) {
  return wallTime(londonParts(at));
}
export function tradingDay(day: Date) {
  const iso = day.toISOString().slice(0, 10);
  return (
    iso >= "2026-01-01" &&
    iso < "2030" &&
    day.getUTCDay() > 0 &&
    day.getUTCDay() < 6 &&
    !holidays.has(iso)
  );
}
export function serviceWindow(at: Date) {
  if (!Number.isFinite(at.getTime())) return false;
  const parts = londonParts(at);
  const part = (key: string) => parts[key];
  return tradingDay(wallTime(parts)) && +part("hour") >= 9 && +part("hour") < 16;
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
