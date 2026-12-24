import { useState } from "react";
import { toast } from "sonner";
import { winterMenu } from "@/lib/cafe-season";
import { money } from "@/lib/format";
import { supabase } from "@/integrations/supabase/client";
import { callOperationsRpc } from "@/lib/ops-rpc";
import { askConfirm } from "@/lib/confirm";

export function SeasonalReview({
  items,
  refresh,
}: {
  items: {
    active: boolean;
    allergens: string[];
    portion_note: string | null;
    cost_cents: number;
  }[];
  refresh: () => Promise<void>;
}) {
  const [brand, setBrand] = useState(winterMenu[0].brand);
  const [busy, setBusy] = useState(false);
  const live = items.filter((i) => i.active);
  async function stage() {
    if (
      !(await askConfirm({
        title: "Stage the St Albans menu?",
        description:
          "Create 53 inactive dishes, their prices and modifier choices for review. Existing items and orders stay unchanged. Review ingredients, portions, recipes and allergens before activation.",
        confirmLabel: "Create drafts",
      }))
    )
      return;
    setBusy(true);
    try {
      await callOperationsRpc(supabase, "cafe1_stage_range", {
        _items: winterMenu,
      });
      await refresh();
      toast.success(
        "Drafts saved under inactive menu categories. Review each before enabling.",
      );
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Refresh the menu before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mx-auto my-4 max-w-7xl rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer text-lg font-bold">
        Café 1 Classics & partner menus · 53 proposed dishes
      </summary>
      <p className="my-3">
        Enabled items to check ·{" "}
        {live.filter((i) => !i.allergens?.length).length} without listed
        allergens · {live.filter((i) => !i.portion_note).length} without portion
        notes · {live.filter((i) => !i.cost_cents).length} without costs
      </p>
      <div className="flex flex-wrap gap-3">
        <select
          className="rounded-xl border bg-background p-3"
          aria-label="Review range"
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
        >
          {[...new Set(winterMenu.map((i) => i.brand))].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <a className="p-3 underline" href="/admin/inventory">
          Recipes & stock
        </a>
        <a className="p-3 underline" href="/staff-hours">
          Attendance
        </a>
        <button
          className="rounded-xl bg-primary p-3 text-primary-foreground"
          type="button"
          disabled={busy}
          onClick={() => void stage()}
        >
          Stage all as inactive
        </button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {winterMenu
          .filter((i) => i.brand === brand)
          .map((i) => (
            <article className="rounded-xl border p-3" key={i.id}>
              <b>
                {i.name} · {money(i.price)} base
              </b>
              <p>{i.description}</p>
              {i.groups.map((g) => (
                <p className="mt-1 text-sm" key={g.n}>
                  {g.n} ·{" "}
                  {g.a
                    .map(([n, p]) => n + (p ? " +" + money(Number(p)) : ""))
                    .join(", ")}
                </p>
              ))}
            </article>
          ))}
      </div>
    </details>
  );
}
