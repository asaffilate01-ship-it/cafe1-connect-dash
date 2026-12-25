import { DishPrint } from "@/components/dish-print";
import { useState } from "react";
import { reviewFile, type MealReview } from "@/lib/meal-review";
import { CustomiseSheet } from "./menu-customise";
import { money } from "@/lib/format";

type Draft = MealReview["drafts"][number];
type Review = Record<string, { price?: string; allergens?: string }>;
function pence(value?: string) {
  if (!value || !/^\d{1,3}(\.\d{1,2})?$/.test(value)) return undefined;
  const [whole, decimal = ""] = value.split(".");
  return Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
}
export function MealDraftReview({ initial }: { initial?: MealReview } = {}) {
  const [drafts, setDrafts] = useState<Draft[]>(initial?.drafts ?? []);
  const [replacement, setReplacement] = useState<MealReview>();
  function openReview(data: MealReview) {
    setReplacement(undefined);
    setPreview(false);
    setActive(0);
    setDrafts(data.drafts);
    setReview(data.review);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [active, setActive] = useState(0);
  const [review, setReview] = useState<Review>(initial?.review ?? {});
  const [preview, setPreview] = useState(false);
  const draft = drafts[active];
  const base = draft?.name;
  const options =
    draft?.groups.flatMap((group, index) =>
      group.options.map((name, n) => {
        const key = [base, group.name, name].join("/");
        const required = group.name !== "Extras";
        return {
          id: key,
          name,
          description: review[key]?.allergens || "Allergen review pending",
          price_cents: pence(review[key]?.price) ?? 0,
          pendingPrice: pence(review[key]?.price) === undefined,
          is_veg: false,
          group_name: group.name,
          group_type: required ? "single" : "multi",
          required,
          min_selections: required ? 1 : 0,
          max_selections: required ? 1 : null,
          sort_order: index * 100 + n,
        };
      }),
    ) ?? [];
  const basePrice = pence(review[base]?.price);
  const priced = !!basePrice && options.every((m) => !m.pendingPrice);
  function row(key: string, label: string, main = false) {
    const entry = review[key] ?? {};
    const update = (field: string, value: string) =>
      setReview((current) => ({
        ...current,
        [key]: { ...current[key], [field]: value },
      }));
    const price = pence(entry.price);
    return (
      <div
        key={key}
        className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2 border-t py-2 md:grid-cols-[minmax(0,1fr)_8rem_minmax(0,2fr)]"
      >
        <strong className="text-sm">{label}</strong>
        <input
          type="text"
          inputMode="decimal"
          maxLength={12}
          aria-label={label + (main ? " base price" : " surcharge")}
          className="min-h-11 w-full rounded-lg border px-2 aria-invalid:border-destructive"
          placeholder={main ? "Price £" : "+ £"}
          value={entry.price ?? ""}
          onChange={(event) => update("price", event.target.value)}
          aria-invalid={
            !!entry.price && (price === undefined || (main && price === 0))
          }
        />
        <input
          aria-label={label + " allergen notes"}
          placeholder="Allergens and cross-contact notes"
          maxLength={300}
          value={entry.allergens ?? ""}
          onChange={(event) => update("allergens", event.target.value)}
          className="col-span-2 min-h-11 w-full rounded-lg border px-2 text-sm md:col-span-1"
        />
      </div>
    );
  }
  return (
    <details
      className="mx-auto my-3 max-w-7xl rounded-2xl border bg-card p-4"
      open={initial ? true : undefined}
    >
      <summary className="cursor-pointer py-3 font-semibold">
        Private meal drafts · Bowls, curry & mac & cheese
      </summary>
      <p className="text-sm text-muted-foreground">
        For review only. Enter the base price and extra charges in pounds. Enter
        0 for an included choice. Changes last until you leave this page.
        Download a review copy to keep them.
      </p>
      <label className="mt-4 block font-semibold">
        Open a private Café 1 review file
        <input
          type="file"
          accept=".json,application/json"
          className="my-2 block min-h-11 max-w-full text-sm"
          disabled={busy || !!replacement}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            setError(false);
            try {
              if (file.size > 512000) throw Error();
              const data = reviewFile.parse(JSON.parse(await file.text()));
              if (Object.keys(review).length) setReplacement(data);
              else openReview(data);
            } catch {
              setError(true);
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      <p className="text-sm text-muted-foreground">
        The file stays on this device. Previewing cannot place an order or
        publish a dish.
      </p>
      {replacement && (
        <div role="alert" className="my-3 rounded-xl border p-3">
          <p>Replace this review? Download your changes first to keep them.</p>
          <button
            type="button"
            className="min-h-12 pr-4 font-semibold"
            onClick={() => setReplacement(undefined)}
          >
            Keep current review
          </button>
          <button
            type="button"
            className="min-h-12 font-semibold text-primary"
            onClick={() => openReview(replacement)}
          >
            Replace review
          </button>
        </div>
      )}
      {busy && <p role="status">Loading drafts…</p>}
      {error && (
        <p role="alert">
          Check the Café 1 review file and try again. The previous review is
          unchanged.
        </p>
      )}
      {draft && (
        <>
          <div className="my-4 flex flex-wrap gap-2">
            {drafts.map((d, i) => (
              <button
                key={d.name}
                type="button"
                aria-pressed={i === active}
                className="min-h-11 rounded-full border px-5 font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                onClick={() => setActive(i)}
              >
                <DishPrint variant="tab" name={d.name}/>{d.name}
              </button>
            ))}
          </div>
          {base==="Mac & cheese" && <p className="mb-2 font-semibold">Pasta · Standalone dish</p>}
          {row(base, base, true)}
          {draft.groups.map((g) => (
            <fieldset key={g.name} className="mt-4">
              <legend className="pb-2 text-sm font-bold text-primary">
                {g.name} · {g.name === "Extras" ? "Optional" : "Choose one"}
              </legend>
              {g.options.map((name) =>
                row([base, g.name, name].join("/"), name),
              )}
            </fieldset>
          ))}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="min-h-12 rounded-full bg-primary px-5 font-semibold text-primary-foreground"
              onClick={() => setPreview(true)}
            >
              Preview {base.toLowerCase()}{draft.groups.length ? " choices" : ""}
            </button>
            <button
              type="button"
              className="min-h-12 rounded-full border px-4 font-semibold"
              onClick={() => {
                const blob = new Blob(
                  [
                    JSON.stringify(
                      {
                        status: "private review",
                        currency: "GBP",
                        drafts,
                        review,
                      },
                      null,
                      2,
                    ),
                  ],
                  { type: "application/json" },
                );
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = "cafe1-meal-review.json";
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              Download all drafts
            </button>
            <span role="status">
              {priced
                ? "Base price " + money(basePrice!)
                : "Pricing incomplete"}
            </span>
          </div>
          {preview && (
            <CustomiseSheet
              preview={{ priced }}
              item={{
                id: "preview",
                name: base,
                description: review[base]?.allergens || null,
                price_cents: basePrice ?? 0,
                is_veg: false,
              }}
              mods={options}
              onClose={() => setPreview(false)}
            />
          )}
        </>
      )}
    </details>
  );
}
