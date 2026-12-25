import { useState, useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { jurorBalances } from "@/lib/jury-balance.functions";
import { money } from "@/lib/format";

export function JuryBalance({ code }: { code?: string }) {
  const [open, setOpen] = useState(!code);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!open) return;
    function reset() {
      setVersion((n) => n + 1);
      if (code) setOpen(false);
    }
    function visibility() {
      if (document.hidden) reset();
    }
    const timer = window.setTimeout(reset, 180000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", reset);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", reset);
    };
  }, [open, code, version]);
  return (
    <div className="rounded-2xl border bg-card px-3 py-1 text-sm">
      {code && (
        <button
          type="button"
          className="min-h-11 w-full text-left font-bold"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide usher orders" : "Usher orders · Check or pay a balance"}
        </button>
      )}
      {open && <BalanceForm key={version} code={code} />}
    </div>
  );
}

function BalanceForm({ code }: { code?: string }) {
  const [verifiedId, setVerifiedId] = useState("");
  const id = code || verifiedId;
  const pending = useRef(false);
  const load = useServerFn(jurorBalances);
  const navigate = useNavigate();
  const [state, setState] =
    useState<Awaited<ReturnType<typeof jurorBalances>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canPay = !!state?.enabled && !!state.balances.length;
  return (
    <form
      className="space-y-3 py-3"
      autoComplete="off"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending.current) return;
        const form = event.currentTarget;
        const fields = new FormData(form);
        const pin = String(fields.get("pin"));
        const juror = id || String(fields.get("juror")).trim().toUpperCase();
        const selected = (
          event.nativeEvent as SubmitEvent
        ).submitter?.getAttribute("value");
        const pay = state?.balances.find((row) => row.id === selected);
        form.reset();
        pending.current = true;
        setBusy(true);
        setError("");
        try {
          const result = await load({
            data: {
              code: juror,
              pin,
              ...(pay ? { pay: { id: pay.id, amount: pay.amount } } : {}),
            },
          });
          if (!form.isConnected || document.hidden) return;
          if (result.payment) {
            await navigate({
              to: "/pay/$orderId",
              params: { orderId: result.payment.id },
              search: { token: result.payment.token },
            });
          } else {
            setVerifiedId(juror);
            setState(result);
          }
        } catch (e) {
          setState(undefined);
          setVerifiedId("");
          setError(e instanceof Error ? e.message : "Please try again.");
        } finally {
          pending.current = false;
          setBusy(false);
        }
      }}
    >
      {!id && (
        <label className="block text-sm font-semibold">
          Juror ID
          <input
            name="juror"
            type="password"
            autoComplete="off"
            minLength={3}
            maxLength={40}
            required
            className="mt-2 block h-12 w-full rounded-xl border bg-background px-3"
          />
        </label>
      )}
      {(!state || canPay) && (
        <>
          <label className="block text-sm font-semibold">
            {canPay ? "Re-enter your PIN to pay" : "Private six-digit PIN"}
            <input
              name="pin"
              onKeyDown={(event) => {
                if (canPay && event.key === "Enter") event.preventDefault();
              }}
              autoComplete="off"
              type="password"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              className="mt-2 block h-12 w-full rounded-xl border bg-background px-3"
            />
          </label>
          {!state && (
            <button
              disabled={busy}
              className="min-h-12 w-full rounded-full bg-primary px-5 font-semibold text-primary-foreground"
            >
              {busy ? "Checking…" : "Check balance"}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {state && !state.balances.length && (
        <p role="status">No outstanding usher orders.</p>
      )}
      {state?.balances.map((row) => (
        <div
          key={row.id}
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted p-3"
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
      {!code && verifiedId && (
        <button
          type="button"
          disabled={busy}
          className="min-h-11 w-full rounded-full border font-bold"
          onClick={(e) => {
            e.currentTarget.form?.reset();
            setVerifiedId("");
            setState(undefined);
            setError("");
          }}
        >
          Finish
        </button>
      )}
    </form>
  );
}
