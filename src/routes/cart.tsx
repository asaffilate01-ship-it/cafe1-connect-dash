import { loadPublicMenu } from "@/lib/public-menu";
import { CustomiseSheet } from "@/components/menu-customise";
import { useQuery } from "@tanstack/react-query";
import { CAFE_RANGES,cafeRangeFor } from "@/lib/cafe-ranges";
import { useJurySession } from "@/lib/jury-session";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTab } from "@/lib/tab";
import { useEffect, useRef, useState } from "react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { basketGroups, cart, useCart, type CartItem } from "@/lib/cart";
import { money } from "@/lib/format";
import { Minus, Plus, Trash2, Pencil, ChevronLeft } from "lucide-react";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "Your basket — Café 1 St Albans" },
      {
        name: "description",
        content:
          "Review your Café 1 St Albans basket, adjust quantities and add-ons, then head to checkout for delivery, collection or dine-in.",
      },
      { property: "og:title", content: "Your basket — Café 1 St Albans" },
      {
        property: "og:description",
        content:
          "Review your Café 1 St Albans basket, adjust quantities and add-ons, then head to checkout for delivery, collection or dine-in.",
      },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const c = useCart();
  const session = useTab();
  const groups=basketGroups(c.items);
  const jury=useJurySession();
  const canMix=!session&&!jury&&groups.length>0&&groups.every(g=>g.id);
  const [editing, setEditing] = useState<CartItem | null>(null);
  const editButton = useRef<HTMLButtonElement | null>(null);
  const { data: catalogue, isFetching, isError, isPaused } = useQuery({
    queryKey: ["menu"],
    enabled: canMix,
    queryFn: loadPublicMenu,
    retry: false,
    refetchOnMount: "always",
    staleTime: 60_000,
  });
  const categoryNames = new Map(catalogue?.cats.map(cat => [cat.id, cat.name]));
  const products = new Map(catalogue?.items.map(item => [item.id, {
    ...item, kitchen: cafeRangeFor(categoryNames.get(item.category_id ?? "") ?? "", item.name),
  }]));
  const brands = new Set([...products.values()].map(item => item.kitchen));
  const editItem = editing && products.get(editing.menu_item_id);
  const options = catalogue?.mods.filter(option => editItem && (option.item_id
    ? option.item_id === editItem.id
    : option.category_id === editItem.category_id)) ?? [];
  const checked = canMix && !!catalogue && !catalogue.unavailable && !isError && !isPaused;
  const unavailable = checked && c.items.some(line => !products.has(line.menu_item_id));
  function closeEdit() {
    setEditing(null);
    requestAnimationFrame(() => {
      const target = editButton.current;
      if (target?.isConnected) target.focus({preventScroll: true});
      else document.getElementById("basket-title")?.focus();
    });
  }
  const menu = jury ? "/jury-menu" : session?.judicial ? "/judges" : "/menu";
  const navigate = useNavigate();
  const hadItems = useRef(false);
  useEffect(() => {
    if (c.items.length > 0) {
      hadItems.current = true;
    } else if (hadItems.current) {
      hadItems.current = false;
      navigate({ to: menu, search: {code: undefined, room: undefined} });
    }
  }, [c.items.length, navigate, menu]);
  const subtotal = c.items.reduce((s, i) => s + i.price_cents * i.qty, 0);
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 pt-7 pb-32">
        {c.items.length > 0 && <Link to={menu} search={{code: undefined, room: undefined}} className="mb-2 inline-flex min-h-11 items-center gap-1 font-semibold text-primary">
          <ChevronLeft size={18}/> Continue ordering
        </Link>}
        <h1 id="basket-title" tabIndex={-1} className="font-display text-4xl font-bold">Your basket</h1>
        {checked && editing && editItem && c.items.includes(editing) && (
          <CustomiseSheet key={editing.id} item={editItem} mods={options} editing={editing} onClose={closeEdit}/>
        )}
        {session?.judicial && (
          <p className="mt-3 font-semibold">
            Judges’ Room delivery · Weekly tab · No delivery charge
          </p>
        )}
        {c.items.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-10 text-center">
            <p className="text-muted-foreground">Your basket is empty.</p>
            <Link
              to={menu} search={{code: undefined, room: undefined}}
              className="mt-4 inline-flex h-11 items-center rounded-full bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Browse the menu
            </Link>
          </div>
        ) : (
          <>
            <div className="sticky top-[calc(81px+env(safe-area-inset-top))] z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-sm [@media(max-height:540px)]:static">
              <div aria-live="polite">
                <p className="text-sm text-muted-foreground">Subtotal</p>
                <p className="font-display text-2xl font-bold">{money(subtotal)}</p>
              </div>
              {unavailable ? <span role="alert" className="text-sm font-medium text-red-800">Remove unavailable items first</span> : (
                <Link to="/checkout" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary-hover sm:max-w-64">
                  Checkout
                </Link>
              )}
            </div>
            {canMix && !checked && !isFetching && <p className="my-3" role="alert">We couldn’t refresh your options. Please reload before editing.</p>}
            {groups.map(group=><section key={group.id??"legacy"} className="mt-5 rounded-2xl border border-border bg-card">
              {group.id && <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl bg-primary-soft px-4 py-3">
                <h2 className="font-display text-xl font-bold">{group.name}</h2>
                <strong>{money(group.subtotal)}</strong>
              </div>}
              <ul className="divide-y divide-border">
              {group.lines.map((i) => (
                <li key={i.id} className="flex scroll-mt-48 flex-wrap items-center gap-2 p-3 sm:gap-4 sm:p-4">
                  <div className="w-full min-w-0 break-words sm:flex-1">
                    <p className="font-semibold">{i.name}</p>
                    {i.modifiers?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 text-xs text-primary">
                        {i.modifiers.map((m) => (
                          <span
                            key={m.id}
                            className="rounded-full bg-primary/10 px-2 py-0.5"
                          >
                            {m.name}
                            {m.is_veg ? " · Veg" : ""}
                            {m.price_cents ? ` · +${money(m.price_cents)}` : ""}
                          </span>
                        ))}
                      </div>
                    )}
                    {i.notes && (
                      <p className="text-sm italic text-muted-foreground">
                        “{i.notes}”
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {money(i.price_cents)} each
                    </p>
                    {checked && !isFetching && (products.has(i.menu_item_id) ?
                      <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
                        aria-label={`Edit ${i.name}`}
                        onClick={event => { editButton.current = event.currentTarget; setEditing(i); }}>
                        <Pencil size={15}/> Edit options & notes
                      </button>
                      : <p role="alert" className="mt-2 text-sm font-semibold text-red-800">Unavailable · Remove this item to continue.</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 rounded-full border border-border">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${i.name}`}
                      onClick={() => cart.setQty(i.id, i.qty - 1)}
                      className="grid h-11 w-11 place-items-center rounded-full hover:bg-primary-soft"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold">
                      {i.qty}
                    </span>
                    <button
                      type="button"
                      disabled={i.qty >= 50}
                      aria-label={`Increase quantity of ${i.name}`}
                      onClick={() => cart.setQty(i.id, i.qty + 1)}
                      className="grid h-11 w-11 place-items-center rounded-full hover:bg-primary-soft"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="ml-auto text-right font-semibold">
                    {money(i.price_cents * i.qty)}
                  </p>
                  <button
                    type="button"
                    aria-label={`Remove ${i.name} from basket`}
                    onClick={() => cart.remove(i.id)}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-primary-soft hover:text-primary"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
              </ul>
            </section>)}
            {canMix && <div className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-semibold">Add from another brand</h2>
                <Link className="inline-flex min-h-11 items-center font-semibold text-primary" to="/menu" search={{}}>All menus →</Link>
              </div>
              <nav className="flex gap-2 overflow-x-auto pb-2" aria-label="More brands">
                {CAFE_RANGES.filter(r=>brands.has(r.id)&&!groups.some(g=>g.id===r.id)).map(r=>
                  <Link key={r.id} to="/menu" search={{brand:r.id}} className="inline-flex min-h-11 shrink-0 items-center rounded-xl border bg-card px-4 text-sm font-semibold hover:border-primary">{r.name}</Link>)}
              </nav>
            </div>}
          </>
        )}
      </div>
      <SiteFooter />
    </div>
  );
}
