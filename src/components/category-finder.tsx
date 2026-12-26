import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, LayoutGrid, Search, ShoppingBag, X } from "lucide-react";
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

export type DishPanel = "index" | "all" | "deals" | Section | null;

type Props = {
  items: PublicMenu["items"];
  offerings: ReadonlyMap<string, { price: number | null; mods: Modifier[]; deal?: boolean }>;
  select: () => void;
  current?: Section;
  deals?: boolean;
  kiosk?: boolean;
  panel: DishPanel;
  setPanel: (next: DishPanel) => void;
  quickAdd: (item: PublicMenu["items"][number]) => "review" | "blocked" | "added";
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
  panel,
  setPanel,
  quickAdd,
  filtered,
  hasDeals,
  basketCount,
  basketTotal,
  onAdded,
}: Props) {
  const open = panel !== null;
  const listing = panel !== null && panel !== "index";
  const group = listing && panel !== "all" && panel !== "deals" ? panel : undefined;
  const heading = group
    ? sections[group]
    : panel === "all"
      ? "All dishes"
      : panel === "deals"
        ? "Meals up to £6"
        : kiosk
          ? "Choose a category"
          : "Categories";
  const returnTo = useRef<string | undefined>(undefined);
  const origin = useRef({ scroll: 0, term: "" });
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const budget = menuBudget(term);
  const searching = !!term.trim();
  const prefix = normaliseMenuSearch(budget.text);
  const matches = availableSections(open && !listing ? items : []).filter(
    (id) => budget.limit === undefined && matchesMenuQuery({ name: sections[id] }, term),
  );
  const results =
    open && (searching || listing)
      ? items
          .filter((item) => {
            if (group && item.section !== group) return false;
            if (panel === "deals" && !offerings.get(item.id)?.deal) return false;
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
    }
  }, [picked, active]);
  useEffect(() => {
    if (!open) {
      setTerm("");
      setPicked(undefined);
      origin.current = { scroll: 0, term: "" };
      return;
    }
    if (listing) {
      document.getElementById("category-title")?.focus({ preventScroll: true });
    } else if (returnTo.current) {
      const previous = document.getElementById("browse-" + returnTo.current);
      returnTo.current = undefined;
      if (list.current) list.current.scrollTop = origin.current.scroll;
      previous?.focus();
    }
  }, [panel, open, listing]);
  function choose(event: React.MouseEvent, key: DishPanel) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0)
      return;
    origin.current = { scroll: list.current?.scrollTop ?? 0, term };
    changeTerm("");
    setPanel(key);
    select();
  }
  function back() {
    returnTo.current = panel ?? undefined;
    setTerm(origin.current.term);
    setPanel("index");
  }
  function finish(id: string) {
    setPanel(null);
    onAdded(id);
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
          setPanel(value ? "index" : null);
          if (value) changeTerm("");
        }}
      >
        <SheetTrigger id="cafe-categories" className="c1-browse" aria-label="All categories">
          <LayoutGrid size={17} aria-hidden /> Categories
        </SheetTrigger>
        <SheetContent
          side="right"
          className="c1-panel c1-finder"
          data-kiosk={kiosk}
          data-reviewing={!!active}
          data-listing={listing}
          onEscapeKeyDown={(e) => {
            if (listing && !active) {
              e.preventDefault();
              back();
            }
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (listing || kiosk || window.matchMedia("(pointer: coarse)").matches)
              document.getElementById("category-title")?.focus();
            else input.current?.focus();
          }}
        >
          <div className="c1-finder-head">
            <div className="c1-finder-title">
              {listing && (
                <button className="c1-finder-back" aria-label="Back to categories" onClick={back}>
                  <ArrowLeft size={21} aria-hidden />
                </button>
              )}
              <SheetTitle className="font-display text-2xl">
                {group && <CafePrint section={group} />}
                {!listing && kiosk && <img src={logo} width={40} height={40} alt="" />}
                <span id="category-title" tabIndex={-1}>
                  {heading}
                </span>
              </SheetTitle>
            </div>
            <SheetDescription className="sr-only">
              Browse the menu or find a dish to customise.
            </SheetDescription>
            <div className="c1-find">
              <Search size={17} aria-hidden />
              <input
                ref={input}
                aria-label="Find a category or dish"
                placeholder={
                  listing ? "Search " + heading.toLowerCase() : "Find a category or dish"
                }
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
          <div key={panel ?? "closed"} ref={list} className="c1-finder-list">
            {!listing && (
              <nav className="c1-index c1-finder-grid" aria-label="Choose a category">
                {!searching && (
                  <Link
                    to="/menu"
                    search={{ kiosk }}
                    activeOptions={{ exact: true }}
                    id="browse-all"
                    onClick={(e) => choose(e, "all")}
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
                    id="browse-deals"
                    onClick={(e) => choose(e, "deals")}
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
                    id={"browse-" + id}
                    onClick={(e) => choose(e, id)}
                    aria-current={current === id ? "page" : undefined}
                    resetScroll={false}
                  >
                    <CafePrint section={id} />
                    <span>{sections[id]}</span>
                  </Link>
                ))}
              </nav>
            )}
            {(listing || searching) && (
              <p role="status" className="c1-finder-count">
                {results.length
                  ? formatCount(results.length, "dish", "dishes")
                  : matches.length
                    ? "Choose a category above"
                    : "No matches. Try another name or check your filters."}
              </p>
            )}
            {listing && searching && results.length === 0 && (
              <button className="c1-text" onClick={() => changeTerm("")}>
                Show all in this category
              </button>
            )}
            <div className="c1-finder-dishes">
              {results.map((item) => {
                const price = offerings.get(item.id)?.price;
                const hasOptions = !!offerings.get(item.id)?.mods.length;
                return (
                  <div className="c1-result" key={item.id}>
                    <button
                      type="button"
                      id={"pick-" + item.id}
                      className="c1-pick"
                      aria-haspopup="dialog"
                      onClick={() => review(item.id)}
                    >
                      <DishPrint
                        variant="small"
                        category={item.sourceCategory}
                        name={item.name}
                        photo={item.image_url}
                      />
                      <span className="c1-pick-copy">
                        <strong>{item.name}</strong>
                        <small>
                          {group
                            ? item.description
                            : sections[item.section] +
                              (item.description ? " · " + item.description : "")}
                        </small>
                        {!!item.allergens?.length && (
                          <small>Contains {item.allergens.join(", ")}</small>
                        )}
                      </span>
                      <b>
                        {price == null ? "Options" : (hasOptions ? "From " : "") + money(price)}
                      </b>
                      {!listing && <ChevronRight size={17} aria-hidden />}
                    </button>
                    {listing && (
                      <button
                        type="button"
                        className="c1-pick-action"
                        aria-label={(hasOptions ? "Customise " : "Add ") + item.name}
                        aria-haspopup={hasOptions ? "dialog" : undefined}
                        onClick={() => {
                          const result = hasOptions ? "review" : quickAdd(item);
                          if (result === "review") review(item.id);
                          if (result === "added") finish(item.id);
                        }}
                      >
                        {hasOptions ? "Customise" : "Add +"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {open && basketCount > 0 && (
            <div className="c1-finder-actions">
              <Link className="c1-finder-cart" to="/cart" onClick={() => setPanel(null)}>
                <ShoppingBag size={18} aria-hidden /> View basket ({basketCount})
                <strong>{money(basketTotal)}</strong>
              </Link>
              <Link className="c1-checkout-link" to="/cart" search={{checkout:true}} onClick={()=>setPanel(null)}>
                Checkout <span aria-hidden="true">→</span>
              </Link>
            </div>
          )}
          {active && (
            <CustomiseSheet
              key={active.id}
              item={active}
              mods={offerings.get(active.id)!.mods}
              onAdded={() => {
                finish(active.id);
              }}
              onClose={closeReview}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
