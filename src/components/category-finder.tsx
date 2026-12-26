import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, LayoutGrid, Search, ShoppingBag, X } from "lucide-react";
import { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription } from "./ui/sheet";
import { CafePrint } from "./cafe-print";
import logo from "@/assets/cafe1-logo.webp";
import { DishPrint } from "./dish-print";
import { CustomiseSheet, type Modifier } from "./menu-customise";
import type { PublicMenu } from "@/lib/public-menu";
import { money } from "@/lib/format";
import { menuBudget } from "@/lib/menu-budget";
import { formatCount, matchesMenuQuery, normaliseMenuSearch } from "@/lib/menu-discovery";
import { availableSections, sections, type Section } from "@/lib/menu-sections";

type Props = {
  items: PublicMenu["items"];
  offerings: ReadonlyMap<string, { price: number | null; mods: Modifier[] }>;
  select: () => void;
  current?: Section;
  deals?: boolean;
  kiosk?: boolean;
  startOpen: boolean;
  filtered: boolean;
  hasDeals: boolean;
  basketCount: number;
  basketTotal: number;
  onAdded: (id: string) => void;
};

export function CategoryFinder({
  items,
  offerings,
  select,
  current,
  deals,
  kiosk,
  startOpen,
  filtered,
  hasDeals,
  basketCount,
  basketTotal,
  onAdded,
}: Props) {
  const [open, setOpen] = useState(startOpen);
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const budget = menuBudget(term);
  const searching = !!term.trim();
  const prefix = normaliseMenuSearch(budget.text);
  const matches = availableSections(open ? items : []).filter(
    (id) => budget.limit === undefined && matchesMenuQuery({ name: sections[id] }, term),
  );
  const results =
    open && searching
      ? items
          .filter((item) => {
            const price = offerings.get(item.id)?.price;
            if (budget.limit !== undefined && (price == null || price > budget.limit)) return false;
            return matchesMenuQuery(
              item,
              budget.text,
              sections[item.section] + " " + item.sourceCategory,
            );
          })
          .sort(
            (a, b) =>
              Number(normaliseMenuSearch(b.name).startsWith(prefix)) -
              Number(normaliseMenuSearch(a.name).startsWith(prefix)),
          )
      : [];
  const active = items.find((item) => item.id === picked);
  // Re-resolve against this render's eligible dishes. Never substitute a namesake.
  useEffect(() => {
    if (picked && !active) {
      setPicked(undefined);
      setOpen(true);
    }
  }, [picked, active]);
  function choose() {
    setOpen(false);
    select();
  }
  function review(id: string) {
    setPicked(id);
  }
  function changeTerm(value: string) {
    setTerm(value);
    if (list.current) list.current.scrollTop = 0;
  }
  function closeReview() {
    setPicked(undefined);
    requestAnimationFrame(() =>
      document.getElementById("pick-" + picked)?.focus({ preventScroll: true }),
    );
  }
  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (value) changeTerm("");
        }}
      >
        <SheetTrigger id="cafe-categories" className="c1-browse" aria-label="All categories">
          <LayoutGrid size={17} aria-hidden /> Categories
        </SheetTrigger>
        <SheetContent
          side="left"
          className="c1-panel c1-finder"
          data-kiosk={kiosk}
          data-reviewing={!!active}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (kiosk || window.matchMedia("(pointer: coarse)").matches)
              document.getElementById("category-title")?.focus();
            else input.current?.focus();
          }}
        >
          <div className="c1-finder-head">
            <SheetTitle className="font-display text-2xl">
              {kiosk && <img src={logo} width={40} height={40} alt="" />}
              <span id="category-title" tabIndex={-1}>
                {kiosk ? "Choose a category" : "Categories"}
              </span>
            </SheetTitle>
            <SheetDescription className="sr-only">
              Browse the menu or find a dish to customise.
            </SheetDescription>
            <div className="c1-find">
              <Search size={17} aria-hidden />
              <input
                ref={input}
                aria-label="Find a category or dish"
                placeholder="Find a category or dish"
                value={term}
                enterKeyHint="search"
                autoComplete="off"
                maxLength={120}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  if (results.length === 1) review(results[0].id);
                  else list.current?.querySelector<HTMLElement>(".c1-pick, a")?.focus();
                }}
                onChange={(e) => changeTerm(e.target.value)}
              />
              {term && (
                <button
                  aria-label="Clear category search"
                  onClick={() => {
                    changeTerm("");
                    input.current?.focus();
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {filtered && <p className="c1-filter-note">Your menu filters are on</p>}
          </div>
          <div ref={list} className="c1-finder-list">
            <nav className="c1-index c1-finder-grid" aria-label="Choose a category">
              {!searching && (
                <Link
                  to="/menu"
                  search={{ kiosk }}
                  activeOptions={{ exact: true }}
                  onClick={choose}
                  aria-current={!current && !deals ? "page" : undefined}
                  resetScroll={false}
                >
                  All dishes
                </Link>
              )}
              {!searching && hasDeals && (
                <Link
                  to="/menu"
                  search={{ deals: true, kiosk }}
                  onClick={choose}
                  aria-current={deals ? "page" : undefined}
                  resetScroll={false}
                >
                  Meals up to £6
                </Link>
              )}
              {matches.map((id) => (
                <Link
                  key={id}
                  to="/menu"
                  search={{ category: id, kiosk }}
                  onClick={choose}
                  aria-current={current === id ? "page" : undefined}
                  resetScroll={false}
                >
                  <CafePrint section={id} />
                  <span>{sections[id]}</span>
                </Link>
              ))}
            </nav>
            {searching && (
              <p role="status" className="c1-finder-count">
                {results.length
                  ? formatCount(results.length, "dish", "dishes")
                  : matches.length
                    ? "Choose a category above"
                    : "No matches. Try another name or check your filters."}
              </p>
            )}
            {results.map((item) => {
              const price = offerings.get(item.id)?.price;
              return (
                <button
                  type="button"
                  key={item.id}
                  id={"pick-" + item.id}
                  className="c1-pick"
                  aria-haspopup="dialog"
                  onClick={() => review(item.id)}
                >
                  <DishPrint variant="small" category={item.sourceCategory} name={item.name} />
                  <span className="c1-pick-copy">
                    <strong>{item.name}</strong>
                    <small>
                      {sections[item.section]}
                      {item.description && " · " + item.description}
                    </small>
                    {!!item.allergens?.length && (
                      <small>Contains {item.allergens.join(", ")}</small>
                    )}
                  </span>
                  <b>{price == null ? "Options" : "From " + money(price)}</b>
                  <ChevronRight size={17} aria-hidden />
                </button>
              );
            })}
          </div>
          {basketCount > 0 && (
            <Link className="c1-finder-cart" to="/cart" onClick={() => setOpen(false)}>
              <ShoppingBag size={18} aria-hidden /> View basket ({basketCount}){" "}
              <strong>{money(basketTotal)}</strong>
            </Link>
          )}
          {active && (
            <CustomiseSheet
              key={active.id}
              item={active}
              mods={offerings.get(active.id)!.mods}
              onAdded={() => {
                setOpen(false);
                onAdded(active.id);
              }}
              onClose={closeReview}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
