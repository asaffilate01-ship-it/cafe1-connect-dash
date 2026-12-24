import { supabase } from "@/integrations/supabase/client";
import { publicDish } from "@/lib/public-dish";
import { useQuery } from "@tanstack/react-query";
import { CAFE_RANGES,cafeRangeFor } from "@/lib/cafe-ranges";
import { useJurySession } from "@/lib/jury-session";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTab } from "@/lib/tab";
import { useEffect, useRef } from "react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { basketGroups, cart, useCart } from "@/lib/cart";
import { money } from "@/lib/format";
import { Minus, Plus, Trash2 } from "lucide-react";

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
  const {data:brands}=useQuery({
    queryKey:["basket-available-brands"],
    enabled:canMix,
    retry:false,
    staleTime:60000,
    queryFn:async()=>{
      const [cats,products]=await Promise.all([
        supabase.from("menu_categories").select("id,name").eq("active",true),
        supabase.from("menu_items").select("name,category_id").eq("active",true).eq("juror_menu",false)
      ]);
      if(cats.error||products.error)return [];
      const names=new Map(cats.data.map(c=>[c.id,c.name]));
      return [...new Set(products.data.flatMap(i=>{
        const name=publicDish(i.name);
        const category=i.category_id && names.get(i.category_id);
        return name && category ? [cafeRangeFor(category,name)] : [];
      }))];
    }
  });
  const menu = session?.judicial ? "/judges" : "/menu";
  const navigate = useNavigate();
  const hadItems = useRef(false);
  useEffect(() => {
    if (c.items.length > 0) {
      hadItems.current = true;
    } else if (hadItems.current) {
      hadItems.current = false;
      navigate({ to: menu });
    }
  }, [c.items.length, navigate, menu]);
  const subtotal = c.items.reduce((s, i) => s + i.price_cents * i.qty, 0);
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 pt-7 pb-32">
        <h1 className="font-display text-4xl font-bold">Your basket</h1>
        {session?.judicial && (
          <p className="mt-3 font-semibold">
            Judges’ Room delivery · Weekly tab · No delivery charge
          </p>
        )}
        {c.items.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-10 text-center">
            <p className="text-muted-foreground">Your basket is empty.</p>
            <Link
              to={menu}
              className="mt-4 inline-flex h-11 items-center rounded-full bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Browse the menu
            </Link>
          </div>
        ) : (
          <>
            {groups.map(group=><section key={group.id??"legacy"} className="mt-5 rounded-2xl border border-border bg-card">
              {group.id && <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl bg-primary-soft px-4 py-3">
                <h2 className="font-display text-xl font-bold">{group.name}</h2>
                <strong>{money(group.subtotal)}</strong>
              </div>}
              <ul className="divide-y divide-border">
              {group.lines.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 p-3 sm:gap-4 sm:p-4">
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
                {CAFE_RANGES.filter(r=>brands?.includes(r.id)&&!groups.some(g=>g.id===r.id)).map(r=>
                  <Link key={r.id} to="/menu" search={{brand:r.id}} className="inline-flex min-h-11 shrink-0 items-center rounded-xl border bg-card px-4 text-sm font-semibold hover:border-primary">{r.name}</Link>)}
              </nav>
            </div>}
            <div className="mt-6 flex items-center justify-between rounded-2xl border border-border bg-card p-5">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-display text-2xl font-bold">
                {money(subtotal)}
              </span>
            </div>
            <Link
              to="/checkout"
              className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground shadow-brand transition hover:bg-primary-hover"
            >
              Checkout
            </Link>
          </>
        )}
      </div>
      <SiteFooter />
    </div>
  );
}
