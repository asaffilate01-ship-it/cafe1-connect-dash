import { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription, SheetClose } from "@/components/ui/sheet";
import { useQuery } from "@tanstack/react-query";
import { money } from "@/lib/format";
import { cart, useCart } from "@/lib/cart";
import { supabase } from "@/integrations/supabase/client";
import { callOperationsRpc } from "@/lib/ops-rpc";
import { validateModifierSelection } from "@/lib/modifier-rules";
import { CafePrint } from "./cafe-print";
import type { Section } from "@/lib/menu-sections";
import { REWARD_TIERS } from "@/lib/loyalty-tiers";
export function MenuBanner({title,children,section}:{title:string;children:React.ReactNode;section?:Section}) {
  return <section className="c1-cover">
    <div>
      <p className="c1-kicker">Café 1 · St Albans</p>
      <h1>{title}</h1>
      {children}
    </div>
    <aside aria-hidden="true" className="c1-table">
      <CafePrint section={section==="drinks"?"desserts":"drinks"}/>
      <CafePrint section={section ?? "sandwiches"}/>
      <CafePrint section={section==="breakfast"?"wraps":"breakfast"}/>
    </aside>
  </section>
}

export function MenuInfo({search}:{search:(term:string)=>void}) {
  const { data } = useQuery({
    queryKey: ["cafe1-popular-public"],
    queryFn: () => callOperationsRpc<string[]>(supabase, "cafe1_public_favourites"),
    retry: false, staleTime: 3600000,
  });
  return <Sheet>
    <SheetTrigger className="c1-text">Allergies & more</SheetTrigger>
    <SheetContent className="c1-panel">
      <SheetTitle className="font-display text-3xl">Allergy advice</SheetTitle>
      <SheetDescription className="my-3">Please ask about ingredients and cross-contact before ordering. Missing information does not mean a dish is allergen-free.</SheetDescription>
      <a className="c1-tool" href="tel:+441727753228">Call 01727 753228</a>
      <h3>Rewards</h3>
      <p>Sign in to earn points on eligible paid orders.</p>
      {REWARD_TIERS.map(r=><div className="c1-kitchen" key={r.points}>{r.points} points <b>{r.label}</b></div>)}
      {[{title:"Popular in St Albans",terms:data??[]},{title:"Local searches",terms:["Curry","Coffee","Breakfast","Burgers","Matcha","Pasta"]}].map(group=>
        group.terms.length>0 && <div key={group.title}><h3>{group.title}</h3>
          <div className="flex flex-wrap gap-2">{group.terms.map(term=>
            <SheetClose key={term} className="c1-tool" onClick={()=>search(term)}>{term}</SheetClose>)}</div>
        </div>)}
    </SheetContent>
  </Sheet>
}
export function Pairings() {
  const { items } = useCart();
  const { data } = useQuery({
    queryKey: ["current-cafe-pairings", items.map((i) => i.menu_item_id)],
    queryFn: async () => {
      const products = await supabase
        .from("menu_items")
        .select("id,category_id,price_cents")
        .in(
          "id",
          items.map((i) => i.menu_item_id),
        )
        .eq("active", true)
        .eq("juror_menu", false);
      if (!products.data?.length) return [];
      const options = await supabase
        .from("menu_modifiers")
        .select(
          "id,item_id,category_id,name,price_cents,is_veg,group_name,group_type,required,min_selections,max_selections,is_exclusive",
        )
        .eq("active", true)
        .or(
          "item_id.in.(" +
            products.data.map((i) => i.id).join(",") +
            "),item_id.is.null",
        )
        .order("sort_order");
      if (!options.data) return [];
      return products.data.map((p) => ({
        ...p,
        mods: options.data.filter(
          (m) =>
            m.item_id === p.id ||
            (!m.item_id && p.category_id && m.category_id === p.category_id),
        ),
      }));
    },
    staleTime: 30000,
  });
  if (!data) return null;
  const offers = items.flatMap((line) => {
    const product = data.find(
      (p) =>
        p.id === line.menu_item_id && p.price_cents === line.base_price_cents,
    );
    if (!product) return [];
    const selected = line.modifiers.map((m) => m.id);
    if (
      line.modifiers.some(
        (m) =>
          !product.mods.some(
            (x) => x.id === m.id && x.price_cents === m.price_cents,
          ),
      )
    )
      return [];
    return product.mods
      .filter(
        (m) =>
          !selected.includes(m.id) &&
          m.price_cents > 0 &&
          /meal|drink|can\b|custard|upgrade/i.test(
            (m.group_name ?? "") + " " + m.name,
          ) &&
          !validateModifierSelection(product.mods, [...selected, m.id]).length,
      )
      .slice(0, 8)
      .map((m) => ({ line, m }));
  });
  if (!offers.length) return null;
  return (
    <details className="rounded-2xl border bg-amber-50 p-4 text-stone-950">
      <summary className="cursor-pointer font-semibold">
        Make it a meal or add an extra
      </summary>
      <p className="my-2 text-sm">
        Prices include every portion on the selected line.
      </p>
      {offers.map(({ line, m }) => (
        <button
          className="my-1 block min-h-12 w-full rounded-xl border bg-white p-3 text-left text-sm"
          type="button"
          key={line.id + m.id}
          onClick={() => cart.upgrade(line.id, m)}
        >
          {line.qty} × {line.name} · {m.name}{" "}
          <b>+{money(m.price_cents * line.qty)}</b>
        </button>
      ))}
    </details>
  );
}
