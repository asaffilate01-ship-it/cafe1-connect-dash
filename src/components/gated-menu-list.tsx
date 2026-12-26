import { DishPrint } from "@/components/dish-print";
import { useServerFn } from "@tanstack/react-start";
import { useJurySession } from "@/lib/jury-session";
import { readJuryMenu } from "@/lib/vouchers.functions";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/lib/cart";
import { money } from "@/lib/format";
import { Search, Plus, Leaf, ShoppingBag } from "lucide-react";
import { CustomiseSheet, type Modifier } from "@/components/menu-customise";
import { hasTwoPortions, isValueMealDeal } from "@/lib/cafe-ranges";

type Item = {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_cents: number;
  image_url: string | null;
  is_veg: boolean;
  juror_menu: boolean;
  allergens?: string[];
};

/**
 * Shared item list used by the gated Jury and Judges menus. The gate itself
 * lives in the route — this only renders what the gate has allowed through.
 */
export function GatedMenuList({
  filter,
  emptyMessage,
  juryOnly = false,
}: {
  filter: (item: Item) => boolean;
  emptyMessage: string;
  juryOnly?: boolean;
}) {
  const [q, setQ] = useState("");
  const [customising, setCustomising] = useState<Item | null>(null);
  const cartState = useCart();
  const count = cartState.items.reduce((a, i) => a + i.qty, 0);
  const total = cartState.items.reduce((a, i) => a + i.qty * i.price_cents, 0);

  const jury = useJurySession();
  const loadPrivate = useServerFn(readJuryMenu);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["gated-menu", juryOnly, juryOnly ? jury?.verified_at : null],
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      if (juryOnly) {
        const code = jury?.juror_id ?? jury?.code;
        if (!code) throw Error("Juror ID required");
        const [privateMenu, categories] = await Promise.all([
          loadPrivate({ data: { code } }),
          supabase.from("menu_categories").select("*").eq("active", true).order("sort_order"),
        ]);
        if (categories.error) throw Error("Menu unavailable.");
        return {
          cats: categories.data,
          items: privateMenu.items as Item[],
          mods: privateMenu.mods,
        };
      }
      const [cats, items, mods] = await Promise.all([
        supabase.from("menu_categories").select("*").eq("active", true).order("sort_order"),
        supabase
          .from("menu_items")
          .select(
            "id, category_id, name, description, price_cents, image_url, is_veg, juror_menu, allergens, active, sort_order",
          )
          .eq("active", true)
          .eq("juror_menu", juryOnly)
          .order("sort_order"),
        supabase
          .from("menu_modifiers")
          .select(
            "id,item_id,category_id,name,description,price_cents,is_veg,group_name,group_type,required,min_selections,max_selections,is_exclusive,sort_order",
          )
          .eq("active", true)
          .order("sort_order"),
      ]);
      if (cats.error || items.error || mods.error) throw new Error("Menu unavailable.");
      return { cats: cats.data ?? [], items: (items.data ?? []) as Item[], mods: mods.data ?? [] };
    },
  });

  const sections = useMemo(() => {
    if (!data) return [];
    const ql = q.trim().toLowerCase();
    const items = data.items.filter(
      (i) =>
        filter(i) &&
        (!ql ||
          i.name.toLowerCase().includes(ql) ||
          (i.description ?? "").toLowerCase().includes(ql)),
    );
    return data.cats
      .map((c) => ({ cat: c, items: items.filter((i) => i.category_id === c.id) }))
      .filter((s) => s.items.length > 0)
      .concat(
        items.some((i) => !i.category_id || !data.cats.some((c) => c.id === i.category_id))
          ? [
              {
                cat: { id: "other", name: "Other items" } as (typeof data.cats)[number],
                items: items.filter(
                  (i) => !i.category_id || !data.cats.some((c) => c.id === i.category_id),
                ),
              },
            ]
          : [],
      );
  }, [data, q, filter]);

  const optionsFor = (item: Item): Modifier[] =>
    (data?.mods ?? []).filter(
      (m) => m.item_id === item.id || (!m.item_id && m.category_id === item.category_id),
    );
  return (
    <div className="pb-48 md:pb-28">
      <div className="sticky top-20 z-20 border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
        <div className="relative mx-auto max-w-3xl">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="search" aria-label="Search this menu" placeholder="Search this menu"
            className="h-12 w-full rounded-2xl border border-border bg-card pl-11 pr-4 text-base"
          />
          {sections.length > 1 && <nav aria-label="Menu categories" className="flex gap-2 overflow-x-auto pt-2">
            {sections.map(({cat}) => <a key={cat.id} href={`#dishes-${cat.id}`} className="flex min-h-11 shrink-0 items-center rounded-full border bg-card px-4 text-sm font-semibold">{cat.name}</a>)}
          </nav>}
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4">
        {isLoading ? (
          <p className="py-16 text-center text-sm text-muted-foreground">Loading menu…</p>
        ) : isError ? (
          <p role="alert" className="py-16 text-center text-sm">
            Menu temporarily unavailable. Please try again.
          </p>
        ) : sections.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">{emptyMessage}</p>
        ) : (
          sections.map((section) => (
            <section key={section.cat.id} id={`dishes-${section.cat.id}`} className="scroll-mt-56 py-6">
              <h2 className="font-display text-2xl font-black">{section.cat.name}</h2>
              <ul className="mt-4 space-y-3">
                {section.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4"
                  >
                    <DishPrint name={item.name} category={section.cat.name} photo={item.image_url} variant="small"/>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 font-semibold">
                        {item.name}
                        {item.is_veg ? <Leaf className="h-3.5 w-3.5 text-green-600" /> : null}
                      </p>
                      {item.allergens?.length ? (
                        <p className="text-sm font-medium">
                          Allergens · {item.allergens.join(", ")}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Please ask the team about allergens before ordering.
                        </p>
                      )}
                      {item.description ? (
                        <p className="line-clamp-2 text-sm text-muted-foreground">
                          {item.description}
                        </p>
                      ) : null}
                      <p className="mt-1 text-sm font-bold">
                        {hasTwoPortions(optionsFor(item)) ? "From " : ""}
                        {money(item.price_cents)}
                      </p>
                      {hasTwoPortions(optionsFor(item)) && (
                        <p className="text-xs text-muted-foreground">Small · Regular</p>
                      )}
                      {isValueMealDeal(item.price_cents, optionsFor(item)) && (
                        <p className="text-xs font-semibold text-primary">
                          Water or squash included
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomising(item)}
                      aria-label={`Customise ${item.name}`}
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      {customising && (
        <CustomiseSheet
          item={customising}
          mods={optionsFor(customising)}
          onAdded={() => setCustomising(null)}
          onClose={() => setCustomising(null)}
        />
      )}
      {count > 0 ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0 z-30 border-t border-border bg-background/95 p-4 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-2">
          <Link
            to="/cart"
            className="flex min-h-12 flex-1 flex-wrap items-center justify-center gap-x-2 rounded-xl border px-2 text-sm font-bold"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" /> Basket ({count})
            </span>
            <span aria-live="polite">{money(total)}</span>
          </Link>
          <Link to="/checkout" className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-primary px-3 font-bold text-primary-foreground">
            Checkout <span aria-hidden="true" className="ml-2">→</span>
          </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
