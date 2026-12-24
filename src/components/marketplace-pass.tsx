import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { callOperationsRpc } from "@/lib/ops-rpc";
import { askConfirm } from "@/lib/confirm";
import { toast } from "sonner";
type Ticket = {
  id: string;
  revision: string;
  state: string;
  external_id: string;
  received: string;
  checked: number[];
  snapshot: {
    provider: string;
    ref?: string;
    service?: string;
    status: string;
    notes?: string;
    due?: string;
    items?: {
      name: string;
      qty: number;
      notes?: string;
      sku?: string;
      options: string[];
    }[];
  };
};
const providers: Record<string, string> = {
  deliveroo: "Deliveroo",
  justeat: "Just Eat",
  ubereats: "Uber Eats",
};
export function MarketplacePass() {
  const [busy, setBusy] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey: ["market-pass"],
    queryFn: () => callOperationsRpc<Ticket[]>(supabase, "cafe1_market_pass"),
    retry: false,
    refetchInterval: 10000,
    gcTime: 0,
  });
  async function act(t: Ticket, action: string, line?: number) {
    if (busy) return;
    if (
      ["tablet", "start", "handover"].includes(action) &&
      !(await askConfirm({
        title:
          providers[t.snapshot.provider] +
          " · " +
          (t.snapshot.ref || t.external_id),
        description:
          action === "start"
            ? "Check the tablet, options and existing till tickets. Only start if this order has not already been sent to the kitchen."
            : action === "tablet"
              ? "Confirm the tablet order is already handled, cancelled or duplicated. No provider changes will be sent."
              : "Confirm collection by the correct person and update the provider tablet.",
        confirmLabel: "Confirm",
      }))
    )
      return;
    setBusy(true);
    try {
      await callOperationsRpc(supabase, "cafe1_market_pass", {
        _id: t.id,
        _revision: t.revision,
        _action: action,
        _line: line ?? null,
      });
    } catch {
      toast.error(
        "Ticket changed or connection lost. Check the tablet and refreshed ticket.",
      );
    } finally {
      await refetch();
      setBusy(false);
    }
  }
  if (isError)
    return (
      <p role="status" className="bg-amber-100 p-2 text-sm text-amber-950">
        Marketplace feed unavailable. Check provider tablets.
      </p>
    );
  if (!data?.length) return null;
  return (
    <section
      aria-label="Marketplace tickets"
      className="grid gap-2 p-2 text-stone-950 sm:grid-cols-2 lg:grid-cols-3"
    >
      {data.map((t) => {
        const s = t.snapshot,
          lines = s.items ?? [];
        return (
          <article
            className="rounded-2xl border-4 border-orange-600 bg-white p-3"
            key={t.id}
          >
            <b>
              {providers[s.provider] ?? "Check tablet"} ·{" "}
              {s.ref || t.external_id} · {s.service} · {t.state}
            </b>
            <p>
              {s.status} ·{" "}
              {s.due
                ? new Date(s.due).toLocaleString("en-GB", {
                    timeZone: "Europe/London",
                  })
                : lines.length
                  ? "ASAP"
                  : "Verify time"}{" "}
              · {s.notes}
            </p>
            {t.state === "hold" && (
              <strong>Stop and check the tablet before continuing.</strong>
            )}
            {lines.map((l, i) => (
              <button
                className="my-1 block min-h-12 w-full rounded-lg border p-2 text-left aria-pressed:bg-green-100"
                key={i}
                disabled={busy || t.state !== "preparing"}
                aria-pressed={t.checked.includes(i)}
                onClick={() => void act(t, "toggle", i)}
              >
                {t.checked.includes(i) ? "✓ " : ""}
                {l.qty} × {l.name} {l.options.join(" · ")} {l.notes}
              </button>
            ))}
            <div className="flex flex-wrap gap-3 font-bold">
              {t.state === "review" && (
                <button
                  className="min-h-12"
                  disabled={busy}
                  onClick={() => void act(t, "start")}
                >
                  Verify & start
                </button>
              )}
              {["hold", "review"].includes(t.state) && (
                <button
                  disabled={busy}
                  className="min-h-12"
                  onClick={() => void act(t, "tablet")}
                >
                  Handled on tablet
                </button>
              )}
              {t.state === "preparing" && (
                <button
                  className="min-h-12 disabled:opacity-50"
                  disabled={
                    busy || !lines.length || t.checked.length !== lines.length
                  }
                  onClick={() => void act(t, "ready")}
                >
                  {t.checked.length}/{lines.length} · Mark ready
                </button>
              )}
              {t.state === "ready" && (
                <button
                  className="min-h-12"
                  disabled={busy}
                  onClick={() => void act(t, "handover")}
                >
                  Confirm handover
                </button>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
