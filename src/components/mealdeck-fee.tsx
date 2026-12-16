import { useState } from "react";
import { commissionPence } from "@/lib/st-albans";
import { money } from "@/lib/format";
export function MealDeckFee() {
  const [fields, setFields] = useState(["", "", ""]);
  const [paid, setPaid] = useState(false);
  const [received, delivery, cardFee] = fields.map((s) =>
    /^\d{1,6}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN,
  );
  const valid = delivery + cardFee <= received;
  return (
    <details className="my-5 rounded-2xl border bg-card p-5">
      <summary className="cursor-pointer font-bold">
        MealDeck · check a delivered order
      </summary>
      <p className="my-3 text-sm">
        Use the final amounts after refunds. This calculation does not post or
        pay commission.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        {["Received (£)", "Delivery (£)", "Actual card fee (£)"].map(
          (label, i) => (
            <label className="text-sm font-semibold" key={label}>
              {label}
              <input
                className="mt-2 block min-h-11 w-full rounded-xl border px-3"
                inputMode="decimal"
                value={fields[i]}
                onChange={(e) =>
                  setFields(
                    fields.map((v, j) => (i === j ? e.target.value : v)),
                  )
                }
              />
            </label>
          ),
        )}
      </div>
      <label className="my-4 flex gap-2">
        <input
          type="checkbox"
          checked={paid}
          onChange={(e) => setPaid(e.target.checked)}
        />{" "}
        Delivery confirmed
      </label>
      <output className="font-bold">
        {!valid
          ? "Check all three amounts"
          : paid
            ? "15% commission · " +
              money(
                commissionPence({
                  received,
                  delivery,
                  cardFee,
                  status: "delivered",
                  source: "mealdeck",
                }),
              )
            : "Awaiting delivery"}
      </output>
    </details>
  );
}
