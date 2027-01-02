import { useState } from "react";

type Dish = {
  id: string;
  name: string;
  price_cents: number;
  cost_cents: number;
  active: boolean;
  station_code: string;
  barcode: string | null;
};
export function CategoryReview({ items }: { items: Dish[] }) {
  const [query, search] = useState("");
  const [issues, only] = useState(false);
  const numbers = new Map<string, number>();
  for (const i of items)
    if (i.barcode) numbers.set(i.barcode, (numbers.get(i.barcode) ?? 0) + 1);
  const rows = items.map((i) => ({
    i,
    flags: [
      !i.active && "Hidden",
      !i.station_code?.trim() && "Check station",
      !(i.price_cents > 0) && "Check price",
      !(i.cost_cents > 0)
        ? "Cost missing"
        : i.cost_cents >= i.price_cents
          ? "Review margin"
          : false,
      i.barcode && (numbers.get(i.barcode) ?? 0) > 1 && "Duplicate barcode",
    ].filter(Boolean),
  }));
  const matches = rows.filter(
    ({ i, flags }) =>
      (!issues || flags.length > 0) &&
      [i.name, i.barcode, i.station_code]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <details className="mt-4 min-w-0 rounded-xl border border-border bg-muted/40 px-3">
      <summary className="cursor-pointer py-3 font-semibold">
        Category review · {rows.filter((x) => x.flags.length).length} of{" "}
        {rows.length} to check
      </summary>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Find a dish in this category"
          className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3"
          placeholder="Dish, station or barcode"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={issues}
            onChange={(e) => only(e.target.checked)}
          />
          Needs review
        </label>
      </div>
      <p className="my-2 text-xs">
        Saved price less recorded cost, before extras and fees. Select a row to
        reach its editor.
      </p>
      <div className="max-h-64 overflow-auto pb-3">
        {!matches.length && <p>No matches in this category.</p>}
        {matches.map(({ i, flags }) => (
          <a
            key={i.id}
            href={"#dish-" + i.id}
            className="flex min-h-12 items-center justify-between gap-2 border-t py-2 text-sm"
          >
            <span className="min-w-0 break-words">
              <b>{i.name}</b>
              <small className="block">
                {flags.join(" · ") || i.station_code}
              </small>
            </span>
            <strong className="shrink-0 tabular-nums">
              {i.cost_cents > 0
                ? "£" + ((i.price_cents - i.cost_cents) / 100).toFixed(2)
                : "—"}{" "}
              ↓
            </strong>
          </a>
        ))}
      </div>
    </details>
  );
}
type Ticket = {
  status: string;
  created_at: string;
  items: { qty: number; name: string }[];
};
export function PrepReview({
  tickets,
  now,
}: {
  tickets: Ticket[];
  now: number;
}) {
  const [limit, set] = useState(15);
  const open = tickets.filter(
    (t) =>
      !["completed", "delivered", "ready", "cancelled", "refunded"].includes(
        t.status,
      ),
  );
  if (!open.length) return null;
  const counts = new Map<string, number>();
  for (const ticket of open)
    for (const item of ticket.items)
      counts.set(item.name, (counts.get(item.name) ?? 0) + item.qty);
  const ages = open
    .map((t) => Math.floor((now - Date.parse(t.created_at)) / 60000))
    .filter((a) => Number.isFinite(a) && a >= 0);
  return (
    <details className="col-span-full rounded-xl border border-border bg-card px-3 text-card-foreground">
      <summary className="cursor-pointer py-3 text-sm font-bold">
        {open.length} open · {ages.filter((n) => n >= limit).length} at {limit}+
        min · Prep totals
      </summary>
      <label className="text-sm">
        Review after{" "}
        <select
          className="min-h-11 rounded-lg border bg-background px-3"
          value={limit}
          onChange={(e) => set(Number(e.target.value))}
        >
          {[5, 10, 15, 20, 30].map((m) => (
            <option key={m} value={m}>
              {m} minutes
            </option>
          ))}
        </select>
      </label>
      <p className="my-2 text-xs">
        All units on the open tickets in this view, including checked lines.
        Read each ticket for changes and allergens.
      </p>
      <ul className="grid gap-2 pb-3 sm:grid-cols-3">
        {[...counts]
          .sort((a, b) => b[1] - a[1])
          .map(([name, n]) => (
            <li key={name} className="rounded-lg bg-muted p-2">
              <strong>{n} × </strong>
              {name}
            </li>
          ))}
      </ul>
    </details>
  );
}
