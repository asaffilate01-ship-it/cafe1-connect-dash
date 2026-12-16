import { useCallback, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader } from "@/components/site-header";
import { GatedMenuList } from "@/components/gated-menu-list";
import { closeJudgeSession, verifyTabCode } from "@/lib/accounts.functions";
import { tab, useTab } from "@/lib/tab";
import { jurySession } from "@/lib/jury-session";
import { orderContext } from "@/lib/order-context";
import { cart } from "@/lib/cart";

export function JudicialMenu() {
  const current = useTab(),
    verify = useServerFn(verifyTabCode),
    close = useServerFn(closeJudgeSession);
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [pending, setPending] = useState<"enter" | "exit" | null>(null);
  const filter = useCallback(
    (item: { juror_menu: boolean }) => !item.juror_menu,
    [],
  );
  async function enter() {
    if (busy) return;
    if (
      (cart.get().items.length || jurySession.get() || current) &&
      pending !== "enter"
    ) {
      setPending("enter");
      return;
    }
    setPending(null);
    setBusy(true);
    setError("");
    try {
      const result = await verify({
        data: {
          code: code.replace(/[\s-]/g, "").toUpperCase(),
          judicial: true,
        },
      });
      if (!result.ok || !result.judicialUntil) {
        setError("Check your code or ask Café 1 for a new one.");
        return;
      }
      cart.clear();
      jurySession.clear();
      orderContext.set({ mode: "dine_in", schedule_mode: "asap" });
      tab.set({
        judicial: true,
        account_id: result.account_id,
        name: result.name,
        code: result.code,
      });
      setCode("");
    } catch {
      setError(
        "We couldn’t verify your code. Please try again or speak to Café 1.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      {!current?.judicial || !current.code.startsWith("J:") ? (
        <main className="mx-auto max-w-lg px-5 py-12 sm:py-20">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Court services · St Albans
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold">
            Judges’ Room orders
          </h1>
          <p className="mb-7 mt-4">
            Use the code Café 1 issued to you. We’ll bring your food to the
            Judges’ Room and add the cost to your weekly tab.
          </p>
          <form
            className="rounded-3xl border bg-card p-6 shadow-sm"
            onSubmit={(e) => {
              e.preventDefault();
              void enter();
            }}
          >
            <label className="font-semibold" htmlFor="private-code">
              Your private code
            </label>
            <input
              id="private-code"
              type="password"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="my-3 block min-h-14 w-full rounded-xl border bg-background px-4 font-mono text-xl tracking-widest"
              value={code}
              onChange={(e) => {
                setPending(null);
                setCode(e.target.value);
              }}
              required
              maxLength={20}
            />
            {error && (
              <p role="alert" className="mb-3 text-sm text-destructive">
                {error}
              </p>
            )}
            {pending === "enter" && (
              <p role="status" className="mb-3">
                Starting a Judges’ Room order clears your basket and signs you
                out of any other tab or jury session.{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => setPending(null)}
                >
                  Cancel
                </button>
              </p>
            )}
            <button
              disabled={busy}
              className="min-h-12 w-full rounded-full bg-primary px-5 py-3 font-bold text-primary-foreground"
            >
              {busy
                ? "Checking…"
                : pending === "enter"
                  ? "Clear basket and continue"
                  : "Open the menu"}
            </button>
          </form>
        </main>
      ) : (
        <>
          <section className="border-b bg-primary/5 px-4 py-6">
            <div className="mx-auto max-w-5xl">
              <h1 className="font-display text-3xl font-bold">
                Judges’ Room delivery
              </h1>
              <p className="mt-2">
                Weekly tab · {current.name} · No delivery charge
              </p>
              <button
                className="min-h-11 text-sm font-semibold text-primary underline"
                onClick={async () => {
                  if (cart.get().items.length && pending !== "exit") {
                    setPending("exit");
                    return;
                  }
                  setPending(null);
                  tab.clear();
                  cart.clear();
                  orderContext.clear();
                  try {
                    await close();
                  } catch {
                    setError(
                      "Close this browser before leaving a shared device.",
                    );
                  }
                }}
              >
                {pending === "exit"
                  ? "Clear basket and sign out"
                  : "Sign out or change code"}
              </button>
              {pending === "exit" && (
                <button
                  className="ml-4 min-h-11 underline"
                  onClick={() => setPending(null)}
                >
                  Keep my basket
                </button>
              )}
            </div>
          </section>
          <GatedMenuList
            filter={filter}
            emptyMessage="The menu is being updated. Please speak to Café 1."
          />
        </>
      )}
    </div>
  );
}
