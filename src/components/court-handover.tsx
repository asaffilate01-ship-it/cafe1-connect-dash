import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { JUROR_APPROVED_ROOMS } from "@/lib/juror";
import { money } from "@/lib/format";
import { type HandoverSummary, juryHandover } from "@/lib/pos.functions";

type BasketLine = {
  id: string;
  qty: number;
  modifier_ids: string[];
  notes: string;
};
export function CourtHandover({
  shift,
  lines,
  subtotal,
  onDone,
}: {
  shift: string;
  lines: BasketLine[];
  subtotal: number;
  onDone: (number: number, policy: string) => void;
}) {
  const submit = useServerFn(juryHandover);
  const [quote, setQuote] = useState<HandoverSummary>();
  const [policy, setPolicy] = useState<
    "later" | "before_release" | "saved_card"
  >();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input =
    "mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900";
  return (
    <form
      className="space-y-4 text-sm"
      autoComplete="off"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const fields = new FormData(event.currentTarget);
        if (fields.get("verified") !== "on") return;
        setBusy(true);
        setError("");
        try {
          const result = await submit({
            data: {
              shift,
              subtotal,
              code: String(fields.get("code")),
              room: String(fields.get("room")),
              court: Number(fields.get("court")),
              receipt: String(fields.get("receipt")),
              verified: true,
              items: lines.map((line) => ({
                menu_item_id: line.id,
                qty: line.qty,
                modifier_ids: line.modifier_ids,
                notes: line.notes,
              })),
              ...(quote ? { confirm: quote, policy } : {}),
            },
          });
          if (result.order_number && result.policy)
            onDone(result.order_number, result.policy);
          else setQuote(result);
        } catch (e) {
          setQuote(undefined);
          setPolicy(undefined);
          setError(
            e instanceof Error
              ? e.message
              : "Check existing orders before retrying.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        Use the usher’s verified order slip. Check allergies and extras. Never
        enter a name, case details or PIN.
      </p>
      <fieldset
        className="grid gap-3 sm:grid-cols-2"
        disabled={busy}
        onChange={() => {
          setQuote(undefined);
          setPolicy(undefined);
        }}
      >
        <label>
          Juror ID
          <input
            type="password"
            autoComplete="new-password"
            name="code"
            required
            minLength={3}
            maxLength={40}
            className={input}
          />
        </label>
        <label>
          Court number
          <input
            inputMode="numeric"
            pattern="[1-9][0-9]{0,2}"
            name="court"
            required
            className={input}
          />
        </label>
        <label className="sm:col-span-2">
          Usher handover
          <select className={input} name="room" required defaultValue="">
            <option value="" disabled>
              Select juror rooms
            </option>
            {JUROR_APPROVED_ROOMS.filter((r) => r.id !== "crown-lounge").map(
              (r) => (
                <option key={r.id}>{r.label}</option>
              ),
            )}
          </select>
        </label>
        <label className="sm:col-span-2">
          Unique slip reference · 6–40 letters, digits or hyphens
          <input
            name="receipt"
            minLength={6}
            maxLength={40}
            required
            className={input}
          />
        </label>
        <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            name="verified"
            required
            className="size-5 shrink-0"
          />
          I checked this handover with the court officer and confirmed the order
          and voucher use.
        </label>
      </fieldset>
      {quote && (
        <div
          className="space-y-2 rounded-xl bg-slate-100 p-4 text-slate-900"
          aria-live="polite"
        >
          {(
            [
              ["Meal total", subtotal],
              ["Voucher", quote.voucher],
              ["Food discount", quote.discount],
              ["Extra to pay", quote.excess],
            ] as const
          ).map(([label, value]) => (
            <div className="flex justify-between font-bold" key={label}>
              {label}
              <span>{money(value)}</span>
            </div>
          ))}
          {quote.excess > 0 && (
            <fieldset disabled={busy} className="border-t pt-3">
              <legend className="pt-3 font-bold">
                How should the extra be paid?
              </legend>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="radio"
                  name="policy"
                  required
                  checked={policy === "before_release"}
                  onChange={() => setPolicy("before_release")}
                />
                Hold until payment is confirmed
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="radio"
                  name="policy"
                  required
                  checked={policy === "later"}
                  onChange={() => setPolicy("later")}
                />
                Prepare now · request payment in the jury menu
              </label>
              <label className="flex min-h-11 items-center gap-2 text-slate-600">
                <input
                  type="radio"
                  disabled={!quote.saved}
                  name="policy"
                  checked={policy === "saved_card"}
                  onChange={() => setPolicy("saved_card")}
                />
                {quote.saved
                  ? "Authorised saved card · one charge only"
                  : "Saved card unavailable · verified consent and provider setup required"}
              </label>
            </fieldset>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      <button
        disabled={busy || !!(quote?.excess && !policy)}
        className="min-h-12 w-full rounded-xl bg-primary px-4 font-bold text-primary-foreground disabled:opacity-50"
      >
        {busy
          ? "Checking…"
          : !quote
            ? "Review voucher and excess"
            : !quote.excess
              ? "Place fully covered order"
              : policy === "saved_card"
                ? "Charge authorised excess · " + money(quote.excess)
                : policy === "later"
                  ? "Place order with balance due"
                  : "Hold order for payment"}
      </button>
    </form>
  );
}
