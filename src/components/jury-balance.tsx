import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { jurorBalances } from "@/lib/jury-balance.functions";
import { money } from "@/lib/format";

export function JuryBalance({ code }: { code: string }) {
  const load = useServerFn(jurorBalances);
  const navigate = useNavigate();
  const [state, setState] =
    useState<Awaited<ReturnType<typeof jurorBalances>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <details
      className="mx-auto mt-5 max-w-3xl rounded-2xl border bg-card p-4"
      onToggle={(event) => {
        if (!event.currentTarget.open) {
          setState(undefined);
          setError("");
          event.currentTarget.querySelector("form")?.reset();
        }
      }}
    >
      <summary className="cursor-pointer py-2 font-bold">
        Ordered through an usher? Check or pay a balance
      </summary>
      <form
        className="space-y-3 pt-3"
        autoComplete="off"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          const form = event.currentTarget;
          const pin = String(new FormData(form).get("pin"));
          const selected = (
            event.nativeEvent as SubmitEvent
          ).submitter?.getAttribute("value");
          const pay = state?.balances.find((row) => row.id === selected);
          form.reset();
          setBusy(true);
          setError("");
          try {
            const result = await load({
              data: {
                code,
                pin,
                ...(pay ? { pay: { id: pay.id, amount: pay.amount } } : {}),
              },
            });
            if (!form.closest("details")?.open) return;
            if (result.payment) {
              await navigate({
                to: "/pay/$orderId",
                params: { orderId: result.payment.id },
                search: { token: result.payment.token },
              });
            } else setState(result);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="block text-sm font-semibold">
          {state?.enabled && state.balances.length
            ? "Re-enter your PIN to pay"
            : "Private six-digit PIN"}
          <input
            name="pin"
            autoComplete="off"
            type="password"
            required
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            className="mt-2 block h-12 w-full rounded-xl border bg-background px-3"
          />
        </label>
        <button
          disabled={busy}
          className="min-h-11 rounded-full border px-5 font-semibold"
        >
          {busy ? "Checking…" : "Check balance"}
        </button>
        {error && <p role="alert">{error}</p>}
        {state && !state.balances.length && (
          <p role="status">No outstanding usher orders.</p>
        )}
        {state?.balances.map((row) => (
          <div
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
          >
            <span>
              Order #{row.number} ·{" "}
              {row.held ? "Held for payment" : "Balance due"} ·{" "}
              {money(row.amount)}
            </span>
            {state.enabled ? (
              <button
                value={row.id}
                disabled={busy}
                className="min-h-12 rounded-full bg-primary px-5 font-bold text-primary-foreground"
              >
                Pay {money(row.amount)}
              </button>
            ) : (
              <span>Online payment unavailable. Please contact Café 1.</span>
            )}
          </div>
        ))}
      </form>
    </details>
  );
}
