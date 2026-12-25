import { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription, SheetClose } from "@/components/ui/sheet";
import { useQuery } from "@tanstack/react-query";
import { useCart, type CartItem } from "@/lib/cart";
import { useState, useRef } from "react";
import { useJurySession } from "@/lib/jury-session";
import { useTab } from "@/lib/tab";
import { CustomiseSheet } from "./menu-customise";
import { UpgradeButton } from "./upgrade-button";
import { loadPublicMenu } from "@/lib/public-menu";
import { lineOffer } from "@/lib/upgrade-offer";
import { supabase } from "@/integrations/supabase/client";
import { callOperationsRpc } from "@/lib/ops-rpc";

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
  const jury=useJurySession();
  const tab=useTab();
  const enabled=!jury&&!tab&&items.length>0&&items.every(line=>!!line.kitchen);
  const [editing,setEditing]=useState<CartItem|null>(null);
  const returnTo=useRef<HTMLButtonElement|null>(null);
  const summary=useRef<HTMLElement|null>(null);
  const {data,isFetching,isError,isPaused,isFetchedAfterMount}=useQuery({
    queryKey:["menu"],queryFn:loadPublicMenu,enabled,refetchOnMount:"always",retry:false,
  });
  if(!enabled||!data||data.unavailable||isFetching||isError||isPaused||!isFetchedAfterMount)return null;
  const offers=items.flatMap(line=>{
    const item=data.items.find(i=>i.id===line.menu_item_id);
    if(!item)return [];
    const mods=data.mods.filter(m=>m.item_id?m.item_id===item.id:m.category_id===item.category_id);
    return lineOffer(line,item,mods)?[{item,line,mods}]:[];
  });
  if(!offers.length)return null;
  const active=offers.find(offer=>offer.line===editing);
  return <details className="counter-pairings">
    <summary ref={summary}>Make it a meal or add an extra</summary>
    {offers.map(({line,mods,item})=><UpgradeButton key={line.id} line={line} item={item} mods={mods} showItem
      open={button=>{returnTo.current=button;setEditing(line)}}/>)}
    {active&&<CustomiseSheet key={active.line.id} item={active.item} mods={active.mods} editing={active.line}
      onClose={()=>{
        setEditing(null);
        requestAnimationFrame(()=>{(returnTo.current?.isConnected?returnTo.current:summary.current)?.focus({preventScroll:true})});
      }}/>}
  </details>;
}
