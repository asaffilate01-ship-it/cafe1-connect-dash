import { CafePrint } from "@/components/cafe-print";
import "@/components/order-paper.css";
import { UpgradeButton } from "@/components/upgrade-button";
import { BeforeCheckout } from "@/components/before-checkout";
import { DishPrint } from "@/components/dish-print";
import { suggestions, checkoutOffers } from "@/lib/basket-suggestions";

import { sections } from "@/lib/menu-sections";
import { loadPublicMenu } from "@/lib/public-menu";
import { CustomiseSheet } from "@/components/menu-customise";
import { useQuery } from "@tanstack/react-query";

import { validateModifierSelection } from "@/lib/modifier-rules";
import { useJurySession } from "@/lib/jury-session";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTab } from "@/lib/tab";
import { useEffect, useRef, useState } from "react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { cart, useCart, type CartItem } from "@/lib/cart";
import { money } from "@/lib/format";
import { Minus, Plus, Trash2, Pencil, ChevronLeft } from "lucide-react";

export const Route = createFileRoute("/cart")({
  validateSearch: (s:Record<string,unknown>):{checkout?:boolean} =>
    s.checkout === true || s.checkout === "true" ? {checkout:true} : {},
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
  const {checkout: express} = Route.useSearch();
  const c = useCart();
  const session = useTab();

  const jury=useJurySession();
  const canMix=!session&&!jury&&c.items.length>0&&c.items.every(line=>line.kitchen);
  const [offering,setOffering]=useState(false);
  const offered=useRef(false);
  const checkout=useRef<HTMLAnchorElement>(null);
  const [extra, setExtra]=useState<string>();
  const [editing, setEditing] = useState<CartItem | null>(null);
  const editButton = useRef<HTMLButtonElement | null>(null);
  const { data: catalogue, isFetchedAfterMount, isFetching, isError, isPaused, refetch } = useQuery({
    queryKey: ["menu"],
    enabled: canMix,
    queryFn: loadPublicMenu,
    retry: false,
    refetchOnMount: "always",
    staleTime: 30_000,
    refetchInterval: editing || extra || offering ? false : 60_000,
  });
  const products = new Map(catalogue?.items.map(item => [item.id,item]));
  const editItem = products.get(editing?.menu_item_id ?? extra ?? "");
  function optionsFor(product: NonNullable<typeof editItem>) {
    return catalogue?.mods.filter(option => option.item_id
      ? option.item_id === product.id
      : option.category_id === product.category_id) ?? [];
  }
  const checked = canMix && !!catalogue && !catalogue.unavailable && !isError && !isPaused;
  const unavailable = checked && c.items.some(line => !products.has(line.menu_item_id));
  const changes = new Set((checked ? c.items : []).filter(line=>{
    const product=products.get(line.menu_item_id);
    if (!product) return false;
    const mods=optionsFor(product);
    return product.price_cents!==line.base_price_cents ||
      line.modifiers.some(m=>!mods.some(option=>option.id===m.id && option.price_cents===m.price_cents)) ||
      validateModifierSelection(mods,line.modifiers.map(m=>m.id)).length>0;
  }).map(line=>line.id));
  const changed=changes.size>0;
  const blocked = canMix && (!checked || isFetching || unavailable || changed);
  const browse=checked && !blocked
    ? (["drinks","sides","desserts"] as const).filter(section=>catalogue.items.some(i=>i.section===section))
    : [];
  const courses=checked && !blocked ? suggestions(c.items.map(i=>({id:i.menu_item_id,selected:i.modifiers.map(m=>m.id)})),catalogue.items,catalogue.mods):[];
  const offers=checked && !blocked ? checkoutOffers(c.items,catalogue) : [];
  function closeEdit() {
    setEditing(null);
    setExtra(undefined);
    requestAnimationFrame(() => {
      const target = editButton.current;
      if (target?.isConnected) target.focus({preventScroll: true});
      else document.getElementById("basket-title")?.focus();
    });
  }
  const menu = jury ? "/jury-menu" : session?.judicial ? "/judges" : "/menu";
  const navigate = useNavigate();
  // A menu checkout uses the exact same basket validation and optional
  // upgrade prompt as the review screen. Consume the shortcut once.
  const handled = useRef(false);
  const hasExtras = offers.length > 0;
  const checking = canMix && !isPaused && (!isFetchedAfterMount || isFetching);
  useEffect(() => {
    if (!express || handled.current || !c.items.length || checking) return;
    handled.current = true;
    if (!blocked && !hasExtras) {
      void navigate({to:"/checkout",replace:true});
      return;
    }
    void navigate({to:"/cart",search:{},replace:true,resetScroll:false});
    if (!blocked) {
      offered.current = true;
      setOffering(true);
    }
  }, [express, c.items.length, checking, blocked, hasExtras, navigate]);
  const hadItems = useRef(false);
  useEffect(() => {
    if (c.items.length > 0) {
      hadItems.current = true;
    } else if (hadItems.current) {
      hadItems.current = false;
      navigate({ to: menu, search: {code: undefined, room: undefined} });
    }
  }, [c.items.length, navigate, menu]);
  if (express && c.items.length && (checking || (!blocked && !hasExtras))) {
    return <main className="mx-auto max-w-lg p-8">
      <h1 className="font-display text-3xl font-bold">Checkout</h1>
      <p className="my-4" role="status">Checking prices and availability…</p>
      <Link className="inline-flex min-h-11 items-center font-bold text-primary" to="/cart" search={{}} replace>Review basket</Link>
    </main>;
  }
  const subtotal = c.items.reduce((s, i) => s + i.price_cents * i.qty, 0);
  return (
    <div className="cafe-paper min-h-screen">
      <SiteHeader />
      <div className="mx-auto max-w-4xl px-4 pt-6 pb-32">
        {c.items.length > 0 && <Link to={menu} search={{code: undefined, room: undefined}} className="mb-2 inline-flex min-h-11 items-center gap-1 font-semibold text-primary">
          <ChevronLeft size={18}/> Continue ordering
        </Link>}
        {c.items.length>3 && <a className="float-right inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4" href="#basket-summary">Jump to total ↓</a>}
        <h1 id="basket-title" tabIndex={-1} className="font-display text-4xl font-bold">Your basket</h1>
        {offering && offers.length>0 && (
          <BeforeCheckout offers={offers} subtotal={subtotal} close={()=>{
            setOffering(false);
            requestAnimationFrame(()=>checkout.current?.focus({preventScroll:true}));
          }} select={(item,line)=>{
            setOffering(false);
            editButton.current=null;
            setEditing(line??null);
            setExtra(line?undefined:item.id);
          }}/>
        )}
        {checked && !isFetching && editItem && (!editing || c.items.includes(editing)) && (
          <CustomiseSheet key={editing?.id ?? editItem.id} item={editItem} mods={optionsFor(editItem)} editing={editing ?? undefined} onClose={closeEdit}/>
        )}
        {session?.judicial && (
          <p className="mt-3 font-semibold">
            Judges’ Room delivery · Weekly tab · No delivery charge
          </p>
        )}
        {c.items.length === 0 ? (
          <div className="paper-ticket mt-8 border border-border bg-card p-8 text-center">
            <CafePrint section="drinks"/>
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
            {canMix && !checked && !isFetching && <p className="my-3" role="alert">We couldn’t refresh your options. <button className="paper-back" type="button" onClick={()=>void refetch()}>Try again</button></p>}
            <section aria-label="Order items" className="paper-lines mt-5 border border-border bg-card">
              <ul className="divide-y divide-border">
              {c.items.map((i) => (
                <li key={i.id} className="flex scroll-mt-48 flex-wrap items-center gap-2 p-3 sm:gap-4 sm:p-4">
                  <div className="w-full min-w-0 break-words sm:flex-1">
                    <p className="flex items-center gap-2 font-semibold">{checked && <DishPrint variant="small" photo={products.get(i.menu_item_id)?.image_url} category={products.get(i.menu_item_id)?.sourceCategory} name={i.name}/>}{i.name}</p>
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
                    {changes.has(i.id) && <p className="text-sm font-semibold text-red-800">Edit this item to confirm its current choices and price.</p>}
                    {checked && !blocked && products.has(i.menu_item_id) && <UpgradeButton
                      line={i} item={products.get(i.menu_item_id)!} mods={optionsFor(products.get(i.menu_item_id)!)}
                      open={button=>{editButton.current=button;setExtra(undefined);setEditing(i)}}/>}
                    {checked && !isFetching && (products.has(i.menu_item_id) ?
                      <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
                        aria-label={`Edit ${i.name}`}
                        onClick={event => { editButton.current = event.currentTarget; setExtra(undefined); setEditing(i); }}>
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
            </section>
            {browse.length>0 && (
              <section className="paper-suggest mt-7" aria-label="Complete your meal">
                <h2 className="font-display text-2xl font-bold">{courses.length?"Complete your meal":"Browse the menu"}</h2>
                <nav aria-label="Browse more dishes" className="flex flex-wrap gap-x-5">
                  {browse.map(category=><Link key={category} to="/menu" search={{category}}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">
                    All {sections[category].toLowerCase()} →
                  </Link>)}
                </nav>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {courses.map(({item,price,custom})=>(
                    <button key={item.id} type="button" aria-haspopup="dialog" onClick={event=>{
                      editButton.current=event.currentTarget;setEditing(null);setExtra(item.id)
                    }} className="flex min-h-16 items-center gap-2 border bg-card p-3 text-left text-sm hover:border-primary">
                      <DishPrint variant="small" photo={item.image_url} category={item.sourceCategory} name={item.name}/>
                      <span className="min-w-0 flex-1"><b>{item.name}</b><span className="block text-muted-foreground">{custom?"From ":""}+{money(price)}</span></span>
                      <Plus className="size-5 shrink-0 text-primary" aria-hidden/>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <div id="basket-summary" className="paper-ticket sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-[calc(0.75rem+env(safe-area-inset-bottom))] scroll-mb-28 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-sm">
              <div aria-live="polite">
                <p className="text-sm text-muted-foreground">Subtotal</p>
                <p className="font-display text-2xl font-bold">{money(subtotal)}</p>
              </div>
              {blocked ? <span role="status" className="text-sm font-medium text-red-800">
                {isFetching ? "Checking your basket…" : unavailable ? "Remove unavailable items first" : changed ? "Prices or choices changed. Review your items." : "Refresh the menu before checkout."}
              </span> : (
                <Link ref={checkout} to="/checkout" onClick={event=>{
                    if(!offers.length || offered.current || event.defaultPrevented || event.button!==0 ||
                       event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
                    event.preventDefault();
                    offered.current=true;
                    setOffering(true);
                  }} className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary-hover sm:max-w-64">
                  Checkout
                </Link>
              )}
            </div>
          </>
        )}
      </div>
      <SiteFooter />
    </div>
  );
}
