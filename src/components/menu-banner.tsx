import { useEffect, useRef } from "react";
import { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription, SheetClose } from "@/components/ui/sheet";
import { Store, ArrowUpRight } from "lucide-react";
import { DULCIS_CAKES_URL } from "@/lib/cafe-ranges";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CAFE_RANGES, type CafeRangeId } from "@/lib/cafe-ranges";
import { money } from "@/lib/format";
import { basketGroups, cart, useCart } from "@/lib/cart";
import { supabase } from "@/integrations/supabase/client";
import { callOperationsRpc } from "@/lib/ops-rpc";
import { validateModifierSelection } from "@/lib/modifier-rules";
import food from "@/assets/cafe1-hero.webp";
import { REWARD_TIERS } from "@/lib/loyalty-tiers";
const artwork: Partial<Record<CafeRangeId, string>> = {
  classics: "cafe",
  tarvo: "tavo-chicken",
  loadd: "loadd",
  paratique: "paratique",
  "tarka-box": "tarka-box",
  souvano: "souvano",
  taconelle: "taconelle",
  skorch: "skorch",
  dulcis: "dulcis",
  pastarivo: "pastarivo",
  nusara: "nusara",
  icova: "icova",
  moktl: "moktl",
};
export function BrandRail({available,selected,reset,deals,hasDeals}:{
  available:Set<CafeRangeId>;selected?:CafeRangeId;reset:()=>void;deals?:boolean;hasDeals?:boolean
}) {
  const rail=useRef<HTMLElement>(null);
  const groups=basketGroups(useCart().items);
  useEffect(()=>{
    const el=rail.current;
    const active=el?.querySelector<HTMLElement>('[data-chosen="true"]');
    if(el && active)el.scrollLeft=active.offsetLeft-(el.clientWidth-active.offsetWidth)/2;
  },[selected,deals,available]);
  return <nav className="c1-brands" aria-label="Choose a brand" ref={rail}>
    <Link to="/menu" search={{}} aria-current={!selected&&!deals?"page":undefined} data-chosen={!selected&&!deals} onClick={reset}>All dishes</Link>
    {hasDeals && <Link to="/menu" search={{deals:true}} aria-current={deals?"page":undefined} data-chosen={!!deals} onClick={reset}>Meals up to £6</Link>}
    {CAFE_RANGES.filter(r=>available.has(r.id)).map(r=>{
      const count=groups.find(g=>g.id===r.id)?.count;
      return <Link key={r.id} to="/menu" search={{brand:r.id}} aria-current={selected===r.id?"page":undefined} data-chosen={selected===r.id} onClick={reset}>
        {artwork[r.id] && <img src={"/brands/"+artwork[r.id]+".webp"} alt="" width={42} height={36}/>}
        {r.name}
        {count && <b aria-label={count+" in basket"}>{count}</b>}
      </Link>
    })}
  </nav>
}

export function MenuBanner({selected,deals,multiple,children}:{
  selected?:CafeRangeId; deals?:boolean; multiple?: boolean; children:React.ReactNode;
}) {
  const current = CAFE_RANGES.find(r=>r.id===selected) ?? CAFE_RANGES[0];
  return <section className="c1-cover">
    <div>
      <p className="c1-kicker"><span aria-hidden="true">✳</span> One basket · All brands</p>
      <h1>{deals ? "Meal deals" : !selected && multiple ? "All dishes" : current.name}</h1>
      {children}
    </div>
    {selected && selected!=="classics" && artwork[selected] ?
      <img className="c1-wordmark" src={"/brands/"+artwork[selected]+".webp"} alt="" /> :
      <img src={food} fetchPriority="high" alt="" />}
  </section>
}

export function Kitchens({available,selected,hasDeals,reset}:{
  available:Set<CafeRangeId>; selected?:CafeRangeId; hasDeals:boolean; reset:()=>void;
}) {
  return <Sheet><SheetTrigger className="c1-tool" aria-label="Browse kitchens">
    <Store size={19}/><span>Kitchens</span>
  </SheetTrigger>
  <SheetContent className="c1-panel">
    <SheetTitle className="font-display text-3xl">Our kitchens</SheetTitle>
    <SheetDescription>Mix dishes from any brand and check out together.</SheetDescription>
    <div className="my-4 flex flex-wrap gap-2">
      <SheetClose asChild><Link className="c1-tool" to="/menu" search={{}} onClick={reset}>All dishes</Link></SheetClose>
      {hasDeals && <SheetClose asChild><Link className="c1-tool" to="/menu" search={{deals:true}} onClick={reset}>Meals up to £6</Link></SheetClose>}
    </div>
    {CAFE_RANGES.filter(r=>available.has(r.id)).map(r=>
      <SheetClose key={r.id} asChild>
        <Link to="/menu" search={{brand:r.id}} className="c1-kitchen" aria-current={selected===r.id?"page":undefined} onClick={reset}>
          {artwork[r.id] && <img src={"/brands/"+artwork[r.id]+".webp"} alt="" />}
          <span><b>{r.name}</b><small>{r.detail}</small></span>
          <ArrowUpRight size={18}/>
        </Link>
      </SheetClose>)}
    <a href={DULCIS_CAKES_URL} className="c1-kitchen" target="_blank" rel="noopener noreferrer">Dulcis Cakes ↗</a>
  </SheetContent></Sheet>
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
