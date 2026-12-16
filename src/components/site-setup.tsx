import { StorageLabel } from "./storage-label";
import { assetToken } from "@/lib/site-setup";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { loadSetup, applySetup } from "@/lib/site-setup.functions";
import { type Change, pricePence } from "@/lib/site-setup";
import { money } from "@/lib/format";
import { JUROR_DAILY_ALLOWANCE_CENTS } from "@/lib/juror";
import { askConfirm } from "@/lib/confirm";

const control = "block w-full min-w-0 mt-1 rounded-xl bg-background border p-3 text-base";
const button =
  "min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const panel = "min-w-0 space-y-4 rounded-2xl bg-card p-4 sm:p-6 border";
const kinds = ["set", "cup", "lid"] as const;
const labels = { set: "Cutlery set", cup: "Cup", lid: "Lid" };
export function SiteSetup() {
  const [open, setOpen] = useState(false);
  return (
    <section className="mx-auto max-w-7xl px-4 pt-5">
      <button
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-left"
        onClick={() => setOpen(!open)}
      >
        <span>
          <strong className="block font-display text-xl">St Albans service setup</strong>
          <span className="text-sm text-muted-foreground">
            Jury meals, supplies and kitchen connections
          </span>
        </span>
        <span className="font-semibold text-primary">{open ? "Close" : "Open"}</span>
      </button>
      {open && <Workspace />}
    </section>
  );
}
function Workspace() {
  const [stockId, pickStock] = useState(""),
    [asset, typeAsset] = useState("");
  const load = useServerFn(loadSetup),
    save = useServerFn(applySetup);
  const {
    data: d,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["st-albans-manager-setup"],
    queryFn: () => load(),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const [busy, setBusy] = useState(false),
    [notice, message] = useState(""),
    [source, select] = useState(""),
    [price, charge] = useState(""),
    [portion, describe] = useState(""),
    [checked, check] = useState(false);
  const [choice, choose] = useState<Partial<Record<(typeof kinds)[number], string>>>({}),
    [hot, setHot] = useState<string[] | null>(null);
  if (!d || isError)
    return (
      <div className={panel} role="status">
        {isError ? "Couldn’t load the site. Check your manager access." : "Checking the kitchen…"}{" "}
        <button className="underline" onClick={() => void refetch()}>
          Refresh
        </button>
      </div>
    );
  const config = d.config,
    locked = busy || isFetching || !config;
  const stock = d.stock.find((s) => s.id === stockId);
  const token = assetToken(asset);
  const linked = config?.assets?.[stockId] ?? null;
  const selected = d.items.find((i) => i.id === source);
  const meals = d.items.filter((i) => i.juror_menu);
  const drinks = d.items.filter((i) => i.active && i.is_beverage && !i.juror_menu);
  const picked = hot ?? config?.hot ?? [];
  const map = { ...config?.mapping, ...choice };
  const pence = pricePence(price);
  const supplies = d.stock.filter(
    (i) => i.unit === "each" && i.quantity_on_hand > 0 && i.cost_per_unit_cents > 0,
  );
  async function run(spec: Change, title: string, detail: string) {
    if (locked) return;
    setBusy(true);
    message("");
    try {
      if (!(await askConfirm({ title, description: detail }))) return;
      const result = await save({ data: spec });
      message(
        spec.action === "supplies"
          ? String(result.created) + " supplies created. Enter actual deliveries in Inventory."
          : spec.action === "meal"
            ? "Draft saved. Review it below before publishing."
            : "Saved. The kitchen settings have been updated.",
      );
      typeAsset("");
      choose({});
      setHot(null);
      check(false);
      select("");
      charge("");
      describe("");
      await refetch();
    } catch {
      message(
        "Could not confirm the change. Refresh before retrying. Check required extras, costs and recipe conflicts.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-3 space-y-4">
      <div className={panel}>
        <div className="flex flex-wrap justify-between gap-3">
          <h2 className="font-display text-2xl">Before opening</h2>
          <button
            className="min-h-11 underline"
            disabled={busy || isFetching}
            onClick={() => {
              choose({});
              setHot(null);
              check(false);
              void refetch();
            }}
          >
            Refresh
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [d.tickets ?? "Unknown", "Open tickets"],
            [meals.filter((i) => i.active).length, "Live jury meals"],
            [d.stock.filter((s) => s.quantity_on_hand <= s.reorder_level).length, "Low stock"],
            [config?.queue ?? "—", "Stock updates waiting"],
          ].map(([n, l]) => (
            <div key={l} className="rounded-xl bg-muted p-3">
              <strong className="block text-2xl">{n}</strong>
              {l}
            </div>
          ))}
        </div>
        {!config && (
          <p role="status" className="rounded-xl bg-amber-50 p-3 text-amber-950">
            The setup database is unavailable. Changes are locked. Check the migration and review
            open tickets with the kitchen.
          </p>
        )}
        <p>
          Order setting · {d.accepting ? "Accepting" : "Paused"} · Marketplace receipts awaiting
          review · {config?.receipts ?? "Unavailable"}
        </p>
        <ul>
          {d.providers.map((x) => (
            <li key={x.name}>
              {x.name} ·{" "}
              {x.configured ? "Settings present, test required" : "Off or missing settings"}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-5 font-semibold text-primary">
          <a href="/admin/accounts">Judges’ tabs</a>
          <a href="/admin/juror-attendance">Jury claims</a>
          <a href="/admin/inventory">Inventory</a>
          <a href="/admin/reports">Reports</a>
        </div>
      </div>
      <div
        role="status"
        className="sticky top-2 z-10 rounded-xl bg-foreground text-background empty:hidden"
      >
        {notice && <p className="p-4">{notice}</p>}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className={panel}>
          <h2 className="font-display text-2xl">Make a jury meal</h2>
          <p>
            Choose a dish with no required extras. The public dish stays unchanged. Each small meal
            includes water or squash.
          </p>
          <label className="block">
            Public dish
            <select
              className={control}
              value={source}
              onChange={(e) => {
                select(e.target.value);
                check(false);
              }}
            >
              <option value="">Choose a dish</option>
              {d.items
                .filter((i) => i.active && !i.juror_menu && !i.is_beverage)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} · {money(i.price_cents)}
                  </option>
                ))}
            </select>
          </label>
          <label className="block">
            What is in the small portion?
            <input
              className={control}
              maxLength={90}
              value={portion}
              onChange={(e) => {
                describe(e.target.value);
                check(false);
              }}
            />
          </label>
          <label className="block">
            Meal price in pounds, up to £6
            <input
              className={control}
              inputMode="decimal"
              placeholder="5.50"
              value={price}
              onChange={(e) => charge(e.target.value)}
            />
          </label>
          {price && (
            <p>
              {pence
                ? "Amount above a full daily allowance before discounts · " +
                  money(Math.max(0, pence - JUROR_DAILY_ALLOWANCE_CENTS))
                : "Enter a price from £0.01 to £6.00."}
            </p>
          )}
          {selected && (
            <p>
              Recorded allergens ·{" "}
              {selected.allergens.join(", ") ||
                "None recorded. Check the recipe before continuing."}
            </p>
          )}
          <label className="flex gap-3">
            <input type="checkbox" checked={checked} onChange={(e) => check(e.target.checked)} />I
            checked this portion and both drinks against the recorded allergens.
          </label>
          <button
            className={button}
            disabled={locked || !checked || !selected || !pence || portion.trim().length < 2}
            onClick={() =>
              selected &&
              void run(
                {
                  action: "meal",
                  source,
                  version: selected.updated_at,
                  price: pence,
                  portion,
                  checked: true,
                },
                "Save a private draft?",
                selected.name + " · " + money(pence),
              )
            }
          >
            Save draft
          </button>
          {meals.map((m) => (
            <div className="space-y-2 border-t pt-4" key={m.id}>
              <strong>
                {m.name} · {money(m.price_cents)}
              </strong>
              <p>{m.description}</p>
              <p>Allergens · {m.allergens.join(", ") || "None recorded"}</p>
              <button
                className={button}
                disabled={locked || (!m.active && !!m.category_id)}
                onClick={() =>
                  void run(
                    m.active
                      ? { action: "withdraw", id: m.id, version: m.updated_at }
                      : { action: "publish", id: m.id, version: m.updated_at, checked: true },
                    m.active ? "Remove from the jury menu?" : "Publish for verified jurors?",
                    m.active
                      ? m.name
                      : "Confirm the recipe, stock, allergens, portion and price for " +
                          m.name +
                          " including both drinks.",
                  )
                }
              >
                {m.active
                  ? "Withdraw"
                  : m.category_id
                    ? "Review in menu manager"
                    : "Review and publish"}
              </button>
            </div>
          ))}
        </div>
        <div className={panel}>
          <h2 className="font-display text-2xl">Stock and packaging</h2>
          <p>
            Create missing cutlery, cups, lids, napkins, cloths, washing-up liquid and tissues.
            Enter quantities, costs and reorder levels in Inventory.
          </p>
          <button
            disabled={locked}
            className={button}
            onClick={() =>
              void run(
                { action: "supplies" },
                "Add missing supplies?",
                "New records start at zero. Existing counts stay unchanged.",
              )
            }
          >
            Add starter supplies
          </button>
          <h3 className="font-semibold">Automatic deductions</h3>
          <p>
            Choose stocked items priced per piece. Use a separate stock item for each. Items already
            in a recipe cannot be used here.
          </p>
          {kinds.map((k) => (
            <label key={k} className="block">
              {labels[k]}
              <select
                className={control}
                value={map[k] ?? ""}
                onChange={(e) => choose({ ...choice, [k]: e.target.value })}
              >
                <option value="">Select stock</option>
                {supplies.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} · {i.quantity_on_hand} left
                  </option>
                ))}
              </select>
            </label>
          ))}
          <fieldset>
            <legend className="font-semibold">Which drinks need a cup and lid?</legend>
            <div className="max-h-60 overflow-y-auto">
              {drinks.map((i) => (
                <label key={i.id} className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={picked.includes(i.id)}
                    onChange={(e) =>
                      setHot(
                        e.target.checked ? [...picked, i.id] : picked.filter((v) => v !== i.id),
                      )
                    }
                  />
                  {i.name}
                </label>
              ))}
            </div>
          </fieldset>
          <button
            className={button}
            disabled={
              locked ||
              !picked.length ||
              kinds.some((k) => !map[k]) ||
              new Set(kinds.map((k) => map[k])).size !== 3
            }
            onClick={() =>
              config &&
              void run(
                {
                  action: "pack",
                  set: map.set!,
                  cup: map.cup!,
                  lid: map.lid!,
                  hot: picked,
                  previous: config.mapping,
                  previousHot: [...config.hot].sort(),
                },
                "Confirm packaging use?",
                "Deduct one cutlery set per posted order and one cup and lid for each selected hot drink.",
              )
            }
          >
            Save packaging rules
          </button>
          {config?.history.length ? (
            <div className="space-y-2 border-t pt-4">
              <h3 className="font-semibold">Recent changes</h3>
              {config.history.map((h, i) => (
                <p key={i} className="text-sm">
                  {new Date(h.created_at).toLocaleString("en-GB", { timeZone: "Europe/London" })} ·{" "}
                  {h.action} {h.name}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={panel}>
          <h2 className="font-display text-2xl">Storage labels</h2>
          <p>
            Link a stock item to its fridge, freezer or shelf. Copy the equipment link from{" "}
            <a
              className="underline"
              href="https://haccora.co.uk/app/assets"
              target="_blank"
              rel="noopener noreferrer"
            >
              Haccora assets
            </a>
            . Check the location before printing. Stock changes stay in Café 1.
          </p>
          <label className="block">
            Stock item
            <select
              className={control}
              value={stockId}
              onChange={(e) => {
                pickStock(e.target.value);
                typeAsset("");
              }}
            >
              <option value="">Choose an item</option>
              {d.stock.map((i) => (
                <option value={i.id} key={i.id}>
                  {i.sku} · {i.name}
                </option>
              ))}
            </select>
          </label>
          {stock && linked && <StorageLabel key={linked} token={linked} name={stock.name} />}
          <label className="block">
            Haccora asset link or QR identifier
            <input
              className={control}
              autoComplete="off"
              value={asset}
              onChange={(e) => typeAsset(e.target.value)}
            />
          </label>
          {asset && !token && (
            <p role="alert">
              Use the full Haccora equipment link or the identifier printed below its QR code.
            </p>
          )}
          <div className="flex flex-wrap gap-4">
            <button
              className={button}
              disabled={!stock || !token || locked || token === linked}
              onClick={() =>
                stock &&
                token &&
                void run(
                  { action: "asset", item: stockId, previous: linked, token },
                  "Save storage link?",
                  stock.name + " · " + token,
                )
              }
            >
              Link storage
            </button>
            {linked && stock && (
              <button
                className="underline"
                disabled={locked}
                onClick={() =>
                  void run(
                    { action: "asset", item: stockId, previous: linked, token: null },
                    "Remove this link?",
                    stock.name + " will no longer show an equipment label.",
                  )
                }
              >
                Unlink
              </button>
            )}
          </div>
        </section>
        <section className={panel}>
          <h2 className="font-display text-2xl">Marketplace review</h2>
          <p>
            Match each update with the marketplace tablet. Recording a review won’t send an order to
            the kitchen, cancel food or book a courier.
          </p>
          {config && !config.inbox?.length && <p>No updates waiting.</p>}
          {config?.inbox?.map((r) => (
            <article
              key={JSON.stringify([r.location_id, r.event_id])}
              className="space-y-2 break-words border-t pt-4"
            >
              <strong>
                {r.review_summary?.provider || "Check source"} · {r.external_order}
              </strong>
              <p>
                {new Date(r.event_at).toLocaleString("en-GB", { timeZone: "Europe/London" })} ·{" "}
                {r.review_summary?.status} · {r.review_summary?.total}
              </p>
              {r.review_summary?.needsMapping && <p>Check items and extras on the tablet.</p>}
              {!r.review_summary ? (
                <p>Order details unavailable. Check the tablet and connection.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(["tablet", "duplicate", "cancelled"] as const).map((decision, index) => {
                    const label = ["Handled on tablet", "Duplicate", "Cancellation checked"][index];
                    return (
                      <button
                        className="min-h-11 rounded-xl border px-3 text-sm font-semibold"
                        disabled={locked}
                        key={decision}
                        onClick={() =>
                          void run(
                            {
                              action: "review",
                              location: r.location_id,
                              event: r.event_id,
                              order: r.external_order,
                              decision,
                            },
                            label + "?",
                            "Record your review of " + r.external_order + " only.",
                          )
                        }
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
