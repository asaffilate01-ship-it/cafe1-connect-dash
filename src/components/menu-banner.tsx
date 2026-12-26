import { uniqueFavourites } from "@/lib/menu-highlights";
import type { PublicMenu } from "@/lib/public-menu";
import { DishPrint } from "./dish-print";
import { money } from "@/lib/format";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetClose,
} from "@/components/ui/sheet";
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
import { sections, type Section } from "@/lib/menu-sections";
import { REWARD_TIERS } from "@/lib/loyalty-tiers";
export function MenuBanner({
  title,
  children,
  section,
}: {
  title: string;
  children: React.ReactNode;
  section?: Section;
}) {
  return (
    <section className="c1-cover">
      <div>
        <h1 tabIndex={-1}>{title}</h1>
        {children}
      </div>
      <aside aria-hidden="true" className="c1-table">
        <CafePrint section={section === "drinks" ? "desserts" : "drinks"} />
        <CafePrint section={section ?? "sandwiches"} />
        <CafePrint section={section === "breakfast" ? "wraps" : "breakfast"} />
      </aside>
    </section>
  );
}

type Dishes = PublicMenu["items"];
export function TrendingMenu({
  catalogue,
  eligible,
  price,
  showDish,
  showSection,
  kiosk,
}: {
  catalogue: Dishes;
  eligible: Dishes;
  price: (id: string) => number | null;
  showDish: (id: string) => void;
  showSection: (section: Section) => void;
  kiosk?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["cafe1-popular-public"],
    queryFn: () => callOperationsRpc<string[]>(supabase, "cafe1_public_favourites"),
    enabled: open,
    retry: false,
    staleTime: 300000,
  });
  const available = eligible.filter((item) => price(item.id) != null);
  const picks = uniqueFavourites(data, catalogue, new Set(available.map((i) => i.id)));
  const local = (["breakfast", "burgers", "chicken", "sandwiches", "desserts"] as const).filter(
    (section) => available.some((i) => i.section === section),
  );
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger>Trending</SheetTrigger>
      <SheetContent side="right" className="c1-panel c1-promotions">
        <SheetTitle className="pr-8 font-display text-3xl">Trending at Café 1</SheetTitle>
        <SheetDescription className="my-3">
          Favourites from paid orders over the last 30 days. Your dietary filters still apply.
        </SheetDescription>
        {isLoading ? (
          <p role="status">Checking favourites…</p>
        ) : !picks.length ? (
          <p>No recent favourites to show for this selection.</p>
        ) : (
          picks.map((item) => (
            <SheetClose key={item.id} className="c1-pick" onClick={() => showDish(item.id)}>
              <DishPrint category={item.sourceCategory} name={item.name} photo={item.image_url} />
              <span className="c1-pick-copy">{item.name}</span>
              <b>From {money(price(item.id)!)}</b>
            </SheetClose>
          ))
        )}
        {local.length > 0 && (
          <>
            <h3>Popular in St Albans</h3>
            <p className="mb-4 text-sm">
              Explore categories from{" "}
              {kiosk ? (
                "Just Eat’s St Albans guide"
              ) : (
                <a
                  className="underline"
                  target="_blank"
                  rel="noreferrer"
                  href="https://www.just-eat.co.uk/takeaway/st-albans"
                >
                  Just Eat’s St Albans guide
                </a>
              )}
              . These are local suggestions, not a live ranking.
            </p>
            {local.map((id) => (
              <SheetClose key={id} onClick={() => showSection(id)} className="c1-pick">
                <span className="size-12">
                  <CafePrint section={id} />
                </span>
                <span className="c1-pick-copy">{sections[id]}</span> →
              </SheetClose>
            ))}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function MenuInfo() {
  return (
    <Sheet>
      <SheetTrigger className="c1-text">Allergies & more</SheetTrigger>
      <SheetContent className="c1-panel">
        <SheetTitle className="font-display text-3xl">Allergy advice</SheetTitle>
        <SheetDescription className="my-3">
          Please ask about ingredients and cross-contact before ordering. Missing information does
          not mean a dish is allergen-free.
        </SheetDescription>
        <a className="c1-tool" href="tel:+441727753228">
          Call 01727 753228
        </a>
        <h3>Rewards</h3>
        <p>Sign in to earn points on eligible paid orders.</p>
        {REWARD_TIERS.map((r) => (
          <div className="c1-kitchen" key={r.points}>
            {r.points} points <b>{r.label}</b>
          </div>
        ))}
      </SheetContent>
    </Sheet>
  );
}
export function Pairings() {
  const { items } = useCart();
  const jury = useJurySession();
  const tab = useTab();
  const enabled = !jury && !tab && items.length > 0 && items.every((line) => !!line.kitchen);
  const [editing, setEditing] = useState<CartItem | null>(null);
  const returnTo = useRef<HTMLButtonElement | null>(null);
  const summary = useRef<HTMLElement | null>(null);
  const { data, isFetching, isError, isPaused, isFetchedAfterMount } = useQuery({
    queryKey: ["menu"],
    queryFn: loadPublicMenu,
    enabled,
    refetchOnMount: "always",
    retry: false,
  });
  if (
    !enabled ||
    !data ||
    data.unavailable ||
    isFetching ||
    isError ||
    isPaused ||
    !isFetchedAfterMount
  )
    return null;
  const offers = items.flatMap((line) => {
    const item = data.items.find((i) => i.id === line.menu_item_id);
    if (!item) return [];
    const mods = data.mods.filter((m) =>
      m.item_id ? m.item_id === item.id : m.category_id === item.category_id,
    );
    return lineOffer(line, item, mods) ? [{ item, line, mods }] : [];
  });
  if (!offers.length) return null;
  const active = offers.find((offer) => offer.line === editing);
  return (
    <details className="counter-pairings">
      <summary ref={summary}>Make it a meal or add an extra</summary>
      {offers.map(({ line, mods, item }) => (
        <UpgradeButton
          key={line.id}
          line={line}
          item={item}
          mods={mods}
          showItem
          open={(button) => {
            returnTo.current = button;
            setEditing(line);
          }}
        />
      ))}
      {active && (
        <CustomiseSheet
          key={active.line.id}
          item={active.item}
          mods={active.mods}
          editing={active.line}
          onClose={() => {
            setEditing(null);
            requestAnimationFrame(() => {
              (returnTo.current?.isConnected ? returnTo.current : summary.current)?.focus({
                preventScroll: true,
              });
            });
          }}
        />
      )}
    </details>
  );
}
