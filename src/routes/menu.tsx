import {pages} from "@/lib/access-pages";
import { publicDish, ST_ALBANS_SITE } from "@/lib/public-dish";
import "@/components/menu.css";
import { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetClose, SheetDescription } from "@/components/ui/sheet";
import { BrandRail, Kitchens, MenuInfo, MenuBanner } from "@/components/menu-banner";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-auth";
import { getCustomerFavourites, toggleFavourite } from "@/lib/customer-experience.functions";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { PromoBanner } from "@/components/promo-banner";
import { PromoCarousel } from "@/components/promo-carousel";
import { StoreStatus } from "@/components/store-status";
import { basketGroups, cart, useCart } from "@/lib/cart";
import { money } from "@/lib/format";
import {
  Plus,
  Minus,
  Search,
  Leaf,
  ShoppingBag,
  X,
  Settings2,
  List,
  Flame,
  Snowflake,
  Tag,
  Heart,
} from "lucide-react";
import { toast } from "sonner";
import { OrderSetupGate } from "@/components/order-setup-gate";
import { useJurySession } from "@/lib/jury-session";
import { describeContext, orderContext, useOrderContext } from "@/lib/order-context";
import { setMenuBrowsingIntent } from "@/lib/menu-intent";
import { CustomiseSheet, type Modifier } from "@/components/menu-customise";
import { CAFE_RANGES, cafeRangeFor, parseCafeRange, hasTwoPortions, isValueMealDeal, type CafeRangeId } from "@/lib/cafe-ranges";
import { formatCount, matchesMenuQuery } from "@/lib/menu-discovery";
import { localBusinessJsonLd } from "@/lib/nap";
import { breadcrumbJsonLd, canonicalLink, jsonLdScript, seoMeta, webPageJsonLd } from "@/lib/seo";

const title = "Halal Breakfast, Lunch & Café Menu in St Albans | Café 1";
const description =
  "Browse Café 1's St Albans menu: halal breakfast, Desi dishes, omelettes, curries, sandwiches, paninis, jackets, coffee and more. Order online.";
const PUBLIC_MENU_STALE_TIME_MS = 60_000;

async function loadPublicMenu() {
  const [cats, items, mods] = await Promise.all([
    supabase
      .from("menu_categories")
      .select("id,name,description,sort_order")
      .eq("site_id", ST_ALBANS_SITE)
      .eq("active", true)
      .order("sort_order"),
    supabase
      .from("menu_items")
      .select(
        "id,category_id,name,description,price_cents,image_url,is_veg,needs_cooking,juror_menu,group_label,allergens,dietary_tags,sort_order",
      )
      .eq("site_id", ST_ALBANS_SITE)
      .eq("active", true)
      .eq("juror_menu", false)
      .gt("price_cents", 0)
      .order("sort_order"),
    pages((a,b)=>    supabase
      .from("menu_modifiers")
      .select(
        "id,item_id,category_id,name,description,price_cents,is_veg,group_name,group_type,required,min_selections,max_selections,is_exclusive,sort_order",
      )
      .eq("active", true)
      .order("sort_order").order("id").range(a,b)),
  ]);
  const unavailable = !!(cats.error || items.error || mods.error);
  const activeCats=new Set((cats.data??[]).map(c=>c.id));
  const publicItems = (unavailable ? [] : items.data ?? []).flatMap(i=>{
    const name=publicDish(i.name)
    return name&&i.category_id&&activeCats.has(i.category_id)?[{...i,name}]:[]
  });
  const publicIds = new Set(publicItems.map((item) => item.id));
  const publicCategoryIds = new Set(publicItems.map((item) => item.category_id));
  return {
    unavailable,
    cats: (cats.data ?? []).filter((category) => publicCategoryIds.has(category.id)),
    items: publicItems,
    mods: (mods.data ?? []).filter((modifier) => modifier.item_id ? publicIds.has(modifier.item_id) : publicCategoryIds.has(modifier.category_id)),
  };
}

type PublicMenu = Awaited<ReturnType<typeof loadPublicMenu>>;
const emptyMenu: PublicMenu = { cats: [], items: [], mods: [], unavailable: false };

type MenuSearch = {
  juror?: boolean;
  brand?: CafeRangeId;
  dish?: string;
  dishId?: string;
  deals?: boolean;
};

// An invalid link is distinct from an ordinary menu visit without a selection.
function parseDishId(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === "string" && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value)
    ? value.toLowerCase()
    : "";
}

export const Route = createFileRoute("/menu")({
  loader: loadPublicMenu,
  validateSearch: (s: Partial<Record<keyof MenuSearch, unknown>>): MenuSearch => ({
    juror: s.juror === true || s.juror === "true" ? true : undefined,
    // Old app versions used dish as free text. Never search by name for a broken ID.
    dishId: parseDishId(s.dishId),
    dish: s.dishId === undefined && typeof s.dish === "string" ? s.dish.slice(0,120) : undefined,
    brand: parseCafeRange(s.brand),
    deals: s.deals === true || s.deals === "true" ? true : undefined,
  }),
  head: () => ({
    meta: seoMeta({ title, description, path: "/menu" }),
    links: [canonicalLink("/menu")],
    scripts: [
      jsonLdScript(localBusinessJsonLd("https://cafe1stalbans.co.uk/icon-512.png")),
      jsonLdScript(webPageJsonLd({ name: title, description, path: "/menu" })),
      jsonLdScript(
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Menu", path: "/menu" },
        ]),
      ),
    ],
  }),
  component: MenuPage,
});

function MenuPage() {
  const initialMenu = Route.useLoaderData() as PublicMenu;
  const { juror: jurorParam, brand, deals, dish, dishId } = Route.useSearch();
  const navigate = useNavigate({ from: "/menu" });
  const ctx = useOrderContext();
  const [gateOpen, setGateOpen] = useState(false);
  const jurySessionActive = useJurySession();
  // The checkout still requires an explicit order context before payment.
  useEffect(()=>{setMenuBrowsingIntent(!ctx)},[ctx]);
  const linked = dishId !== undefined;
  const { data: menu, isLoading, isFetchedAfterMount, isError, isPaused } = useQuery<PublicMenu>({
    queryKey: ["menu"],
    queryFn: loadPublicMenu,
    initialData: initialMenu,
    // Check a native selection against current public stock and options before opening it.
    refetchOnMount: linked || initialMenu.unavailable ? "always" : true,
    // For ordinary browsing, reuse the SSR menu for one minute to
    // avoid immediately repeating all three Supabase queries on hydration.
    staleTime: PUBLIC_MENU_STALE_TIME_MS,
  });

  // A cached menu must not expose stale quick-add buttons during the link check.
  const checkingDish = linked && !isFetchedAfterMount && !isPaused;
  const checkFailed = linked && (isError || isPaused);
  const data = checkingDish || checkFailed ? emptyMenu : menu;

  const [q, setQ] = useState(dish ?? "");
  const [vegOnly, setVegOnly] = useState(false);
  const [temp, setTemp] = useState<"any" | "hot" | "cold">("any");
  const [under5, setUnder5] = useState(false);
  const [excludedAllergen, setExcludedAllergen] = useState("");
  const [dietaryTag, setDietaryTag] = useState("");
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const { user } = useSession();
  const loadFavourites = useServerFn(getCustomerFavourites);
  const saveFavourite = useServerFn(toggleFavourite);
  const [favourites, setFavourites] = useState<Set<string>>(new Set());
  const cartState = useCart();
  const groupsInBasket=basketGroups(cartState.items);
  const cartCount = cartState.items.reduce((a, i) => a + i.qty, 0);
  const cartTotal = cartState.items.reduce((a, i) => a + i.qty * i.price_cents, 0);
  function browseMenuOnly() {
    // Browsing replaces any previous order setup; checkout will ask again if
    // the visitor later adds items and tries to pay.
    if (orderContext.get()) orderContext.clear();
    setMenuBrowsingIntent(true);

    setGateOpen(false);
  }

  function openOrderSetup() {
    setMenuBrowsingIntent(false);

    setGateOpen(true);
  }

  useEffect(() => {
    if (!user) {
      setFavourites(new Set());
      return;
    }
    void loadFavourites({ data: undefined as never })
      .then((ids) => setFavourites(new Set(ids)))
      .catch(() => setFavourites(new Set()));
  }, [loadFavourites, user]);

  const filterOptions = useMemo(() => {
    const allergens = new Set<string>();
    const dietary = new Set<string>();
    for (const item of data?.items ?? []) {
      for (const value of item.allergens ?? []) allergens.add(value);
      for (const value of item.dietary_tags ?? []) dietary.add(value);
    }
    return {
      allergens: [...allergens].sort((a, b) => a.localeCompare(b)),
      dietary: [...dietary].sort((a, b) => a.localeCompare(b)),
    };
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return null;
    const categoryNames = new Map(data.cats.map((category) => [category.id, category.name]));
    const matches = data.items.filter((i) => {
      if (vegOnly && !i.is_veg) return false;
      if (i.juror_menu) return false;
      const categoryName = i.category_id ? categoryNames.get(i.category_id) ?? "" : "";

      if (deals && !isValueMealDeal(i.price_cents, data.mods.filter((m) => m.item_id === i.id || (!m.item_id && m.category_id === i.category_id)))) return false;
      if (temp === "hot" && !i.needs_cooking) return false;
      if (temp === "cold" && i.needs_cooking) return false;
      if (under5 && i.price_cents >= 500) return false;
      if (
        excludedAllergen &&
        (!i.allergens?.length || i.allergens.some((value) => value.toLowerCase() === excludedAllergen.toLowerCase()))
      )
        return false;
      if (
        dietaryTag &&
        !(i.dietary_tags ?? []).some((value) => value.toLowerCase() === dietaryTag.toLowerCase())
      )
        return false;
      const kitchen = cafeRangeFor(categoryName, i.name);
      const label = CAFE_RANGES.find(range => range.id === kitchen)?.name ?? "";
      return matchesMenuQuery(i, q, categoryName + " " + label);
    });
    const items = brand ? matches.filter(i =>
      cafeRangeFor(categoryNames.get(i.category_id ?? "") ?? "", i.name) === brand,
    ) : matches;
    const rank = (name:string) => /^caf[eé] 1 classics$/i.test(name)?0:/^breakfast$/i.test(name)?1:2;
    const cats = data.cats.filter((c) => items.some((i) => i.category_id === c.id)).sort((a,b)=>rank(a.name)-rank(b.name));
    return { cats, items, mods: data.mods, otherMatches: matches.length - items.length };
  }, [data, q, vegOnly, temp, under5, brand, deals, excludedAllergen, dietaryTag]);

  const linkedItem = linked ? filtered?.items.find(item => item.id === dishId) : undefined;

  function dismissDish() {
    return navigate({ search: { brand, deals, juror: jurorParam }, replace: true, resetScroll: false });
  }

  const filtersOn =
    vegOnly || under5 || !!brand || !!deals || temp !== "any" || !!excludedAllergen || !!dietaryTag;
  function clearFilters() {
    resetLocal();
    void navigate({search: {juror:jurorParam}, replace: linked, resetScroll:false});
  }
  function resetLocal() {
    setQ("");
    setVegOnly(false);
    setUnder5(false);
    setTemp("any");
    setExcludedAllergen("");
    setDietaryTag("");
  }

  async function changeFavourite(itemId: string) {
    if (!user) {
      toast.info("Sign in to save favourites", {
        description: "Your favourites will then be available on every device.",
      });
      return;
    }
    const wasSaved = favourites.has(itemId);
    setFavourites((current) => {
      const next = new Set(current);
      if (wasSaved) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
    try {
      const saved = await saveFavourite({ data: { menu_item_id: itemId } });
      setFavourites((current) => {
        const next = new Set(current);
        if (saved) next.add(itemId);
        else next.delete(itemId);
        return next;
      });
    } catch (error) {
      setFavourites((current) => {
        const next = new Set(current);
        if (wasSaved) next.add(itemId);
        else next.delete(itemId);
        return next;
      });
      toast.error(error instanceof Error ? error.message : "Could not save favourite");
    }
  }

  // Scrollspy: watch section headers to update active pill.
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const stickyBarRef = useRef<HTMLDivElement | null>(null);
  const [filterOpen,setFilterOpen]=useState(false);
  const [categoryOpen,setCategoryOpen]=useState(false);
  const activeFilters=[vegOnly,under5,temp!=="any",excludedAllergen,dietaryTag].filter(Boolean).length;
  const {available,hasDeals}=useMemo(()=>{
    const names=new Map(data.cats.map(c=>[c.id,c.name]));
    const available=new Set(data.items.map(i=>cafeRangeFor(names.get(i.category_id??"")??"",i.name)));
    const hasDeals=data.items.some(i=>isValueMealDeal(i.price_cents,data.mods.filter(m=>m.item_id===i.id||(!m.item_id&&m.category_id===i.category_id))));
    return {available,hasDeals};
  },[data]);
  const [stickyH,setStickyH]=useState(156);
  useEffect(()=>{
    const bar=stickyBarRef.current;
    if(!bar)return;
    const measure=()=>setStickyH((parseFloat(getComputedStyle(bar).top)||0)+bar.offsetHeight+8);
    const ro=new ResizeObserver(measure);
    ro.observe(bar); measure();
    window.addEventListener("resize",measure);
    return ()=>{ro.disconnect();window.removeEventListener("resize",measure)};
  },[]);
  
  const catIds = filtered?.cats.map((c) => c.id).join(",") ?? "";
  useEffect(() => {
    const ids = catIds ? catIds.split(",") : [];
    if (!ids.length) return;
    setActiveCat((prev) => (prev && ids.includes(prev) ? prev : ids[0]));
    // Deterministic scrollspy: the active category is the last section whose
    // top has passed just under the sticky bar. (An IntersectionObserver ties
    // when a section header sits exactly on the boundary line.)
    const onScroll = () => {
      const line = stickyH + 8;
      let current = ids[0];
      for (const id of ids) {
        const el = sectionRefs.current[id];
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      setActiveCat(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [catIds, stickyH]);

  function jump(id:string){
    setActiveCat(id);
    setCategoryOpen(false);
    requestAnimationFrame(()=>{
      const node=sectionRefs.current[id];
      if(!node)return;
      node.focus({preventScroll:true});
      window.scrollTo({top:node.getBoundingClientRect().top+window.scrollY-stickyH,behavior:"instant"});
    });
  }
  function resultsTop(){
    const bar=stickyBarRef.current;
    if(!bar)return;
    const top=parseFloat(getComputedStyle(bar).top)||0;
    const origin=bar.previousElementSibling?.getBoundingClientRect().bottom;
    if(origin!==undefined && origin<top) window.scrollBy({top:origin-top,behavior:"instant"});
  }
  const categories=filtered?.cats.map(c=>
    <button type="button" key={c.id} data-cat={c.id} aria-current={activeCat===c.id?"true":undefined} onClick={()=>jump(c.id)}>
      {c.name}<small>{filtered.items.filter(i=>i.category_id===c.id).length}</small>
    </button>);
  return (
    <div className="c1-menu">
      <SiteHeader />
      <PromoBanner />
      <div className="c1-width">
        <MenuBanner selected={brand} deals={deals}>
          <button className="c1-order" onClick={openOrderSetup}>
            {ctx?describeContext(ctx):"Order options"} <span>{ctx?"Change":"→"}</span>
          </button>
        </MenuBanner>
        <div className="c1-service">
          <StoreStatus />
          <div><Link to="/jury-menu" search={{code:undefined,room:undefined}}>Jury only</Link>
          <a href="/judges">Judges’ room</a>
          <MenuInfo search={term=>{clearFilters();setQ(term)}} /></div>
        </div>
        {checkingDish && <p role="status" className="py-3">Checking dish availability…</p>}
        {linked && !checkingDish && !linkedItem && !data.unavailable && (
          <div role="alert" className="my-2 rounded-2xl border border-border bg-card p-4">
            <p>{checkFailed ? "We couldn’t check this dish. Please refresh." : "This dish is unavailable. Please choose another."}</p>
            <button className="min-h-11 font-semibold text-primary underline" onClick={clearFilters}>
              Browse the full menu
            </button>
          </div>
        )}
        {jurorParam && <p className="py-2"><Link to="/jury-menu" search={{ code: undefined, room: undefined }} className="font-semibold text-primary underline">Verify your Juror ID to open the Jury Only Menu</Link></p>}
      </div>
      <OrderSetupGate
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        onBrowse={browseMenuOnly}
        dismissible
        juryOnly={!!jurySessionActive}
      />

      <div aria-hidden="true" />
      <div className="c1-dock" ref={stickyBarRef}>
        <div className="c1-width">
          <div className="c1-tools">
            <div className="c1-find">
              <Search size={19}/>
              <input aria-label="Search the menu" placeholder="Find a dish or drink" value={q}
                onChange={e=>{resultsTop();setQ(e.target.value)}}/>
              {q && <button aria-label="Clear search" onClick={()=>{resultsTop();setQ("")}}><X size={18}/></button>}
            </div>
            <Kitchens available={available} hasDeals={hasDeals} selected={brand} reset={resetLocal}/>
            <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
              <SheetTrigger className="c1-tool" aria-label="Filters"><Settings2 size={19}/><span>Filters</span>{activeFilters>0 && <b>{activeFilters}</b>}</SheetTrigger>
              <SheetContent className="c1-panel">
                <SheetTitle className="font-display text-3xl">Filters</SheetTitle>
                <SheetDescription className="my-3">Narrow down the menu.</SheetDescription>
                <div className="flex flex-wrap gap-2">
            <FilterChip
              active={vegOnly}
              onClick={() => setVegOnly((v) => !v)}
              icon={<Leaf className="h-4 w-4" />}
            >
              Vegetarian
            </FilterChip>
            <FilterChip
              active={temp === "hot"}
              onClick={() => setTemp((t) => (t === "hot" ? "any" : "hot"))}
              icon={<Flame className="h-4 w-4" />}
            >
              Hot food
            </FilterChip>
            <FilterChip
              active={temp === "cold"}
              onClick={() => setTemp((t) => (t === "cold" ? "any" : "cold"))}
              icon={<Snowflake className="h-4 w-4" />}
            >
              Cold & drinks
            </FilterChip>
            <FilterChip
              active={under5}
              onClick={() => setUnder5((v) => !v)}
              icon={<Tag className="h-4 w-4" />}
            >
              Under £5
            </FilterChip>
            {filterOptions.allergens.length > 0 && (
              <select
                value={excludedAllergen}
                onChange={(event) => setExcludedAllergen(event.target.value)}
                className="h-10 shrink-0 rounded-full border border-border bg-card px-3 text-sm font-semibold text-muted-foreground outline-none focus:border-primary"
                aria-label="Exclude an allergen"
              >
                <option value="">All allergens</option>
                {filterOptions.allergens.map((value) => (
                  <option key={value} value={value}>
                    Exclude {value}
                  </option>
                ))}
              </select>
            )}
            {filterOptions.dietary.length > 0 && (
              <select
                value={dietaryTag}
                onChange={(event) => setDietaryTag(event.target.value)}
                className="h-10 shrink-0 rounded-full border border-border bg-card px-3 text-sm font-semibold text-muted-foreground outline-none focus:border-primary"
                aria-label="Dietary preference"
              >
                <option value="">All dietary options</option>
                {filterOptions.dietary.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            )}
                </div>
                <p className="my-4 text-sm">For allergy advice, call the café before ordering on <a className="underline" href="tel:+441727753228">01727 753228</a>.</p>
                <div className="flex flex-wrap gap-3">
                  <SheetClose className="c1-order" onClick={resultsTop}>Show {formatCount(filtered?.items.length??0,"item")}</SheetClose>
                  <button className="c1-text" onClick={clearFilters}>Reset all</button>
                </div>
              </SheetContent>
            </Sheet>
            <span className="c1-count" aria-live="polite">{formatCount(filtered?.items.length??0,"item")}</span>
            {(filtersOn||q) && <button className="c1-reset" onClick={()=>{resultsTop();clearFilters()}}>Reset</button>}
          </div>
          {available.size ? <div className="c1-mobile-index">
            <Sheet open={categoryOpen} onOpenChange={setCategoryOpen}>
              <SheetTrigger aria-label="All categories"><List size={21}/></SheetTrigger>
              <SheetContent className="c1-panel" onCloseAutoFocus={event=>{if(document.activeElement?.id.startsWith("cat-"))event.preventDefault()}}>
                <SheetTitle className="font-display text-3xl">Categories</SheetTitle>
                <SheetDescription>Jump to a section</SheetDescription>
                <nav className="c1-index mt-3">{categories}</nav>
              </SheetContent>
            </Sheet>
            <BrandRail available={available} hasDeals={hasDeals} selected={brand} reset={resetLocal} deals={deals}/>
          </div>:null}
        </div>
      </div>
      <div className="c1-width c1-body">
        <aside className="c1-side">
          <p className="c1-kicker">Categories</p>
          <nav aria-label="Menu categories" className="c1-index">{categories}</nav>
        </aside>
        <div className="min-w-0">
          {isLoading && (
            <div className="mt-10 grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl border border-border bg-card"
                />
              ))}
            </div>
          )}

          {data?.unavailable && <p role="alert" className="mt-8 rounded-2xl border border-border bg-card p-5 text-sm">The menu is temporarily unavailable. Please refresh or order at the counter.</p>}
          {filtered && filtered.cats.length === 0 && !isLoading && !data?.unavailable && !linked && (
            <div className="mt-6 rounded-2xl border border-border bg-card p-6 text-center">
              <p className="font-display text-xl font-semibold">No matches</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {q ? `Nothing matches “${q}”.` : "No matching items are available just now."}
              </p>
              {brand && filtered.otherMatches > 0 && (
                <button className="c1-order mt-4" onClick={() => {
                  resultsTop();
                  void navigate({ search: { juror: jurorParam, deals }, resetScroll: false });
                }}>
                  Show {formatCount(filtered.otherMatches, "match", "matches")} across all brands
                </button>
              )}
              <button
                onClick={clearFilters}
                className="mt-4 rounded-full border border-border px-4 py-1.5 text-sm font-medium hover:border-primary hover:text-primary"
              >
                Show all dishes
              </button>
            </div>
          )}

          {filtered?.cats.map((cat) => {
            const items = filtered.items.filter((i) => i.category_id === cat.id);
            if (!items.length) return null;
            const groups = new Map<string, typeof items>();
            for (const it of items) {
              const key = it.group_label ?? "";
              if (!groups.has(key)) groups.set(key, []);
              groups.get(key)!.push(it);
            }
            return (
              <section
                key={cat.id}
                id={`cat-${cat.id}`}
                ref={(el) => {
                  sectionRefs.current[cat.id] = el;
                }}
                className="c1-section" tabIndex={-1}
              >
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-2xl font-bold sm:text-3xl">{cat.name}</h2>
                  <span className="text-xs text-muted-foreground">
                    {formatCount(items.length, "item")}
                  </span>
                </div>
                {cat.description && (
                  <p className="mt-1 text-sm text-muted-foreground">{cat.description}</p>
                )}

                {[...groups.entries()].map(([label, gItems]) => (
                  <div key={label} className="mt-4">
                    {label && (
                      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                        {label}
                      </p>
                    )}
                    <div className="c1-grid">
                      {gItems.map((i) => (
                        <ItemCard
                          key={i.id}
                          item={{...i,kitchen:cafeRangeFor(cat.name,i.name)}}
                          dismissLink={i.id === linkedItem?.id ? dismissDish : undefined}
                          favourite={favourites.has(i.id)}
                          onFavourite={() => void changeFavourite(i.id)}
                          mods={filtered.mods.filter(
                            (m) => m.item_id === i.id || (!m.item_id && m.category_id === cat.id),
                          )}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            );
          })}

          <PromoCarousel />
        </div>
        <aside className="c1-slip">
          <h2><ShoppingBag size={20}/> Your basket</h2>
          {cartCount===0 ? <p>Mix dishes from any brand for one checkout.</p> :
            <><div className="c1-lines">{groupsInBasket.map(group=>
              <section key={group.id??"other"}>
                <h3>{group.name} <span>{money(group.subtotal)}</span></h3>
                {group.lines.map(line=><div key={line.id}>
                  <span>{line.qty} × {line.name}<small>{line.modifiers.map(m=>m.name).join(", ")}</small>
                  {line.notes && <small>“{line.notes}”</small>}</span>
                  <b>{money(line.price_cents*line.qty)}</b>
                </div>)}
              </section>)}</div>
              <Link to="/cart" className="c1-order">View basket <b>{money(cartTotal)}</b></Link></>}
        </aside>
      </div>
      {/* Floating basket bar */}
      {cartCount > 0 && (
        <div className="c1-float fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md justify-center px-4 md:bottom-4">
          <Link
            to="/cart"
            className="group flex w-full items-center justify-between gap-3 rounded-full bg-primary px-4 py-3 text-primary-foreground shadow-brand transition hover:bg-primary-hover"
          >
            <span className="inline-flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-foreground/15 text-sm font-bold">
                {cartCount}
              </span>
              <span className="font-semibold">View basket{groupsInBasket.length>1 ? <small className="block text-left">{groupsInBasket.length} brands</small>:null}</span>
            </span>
            <span className="inline-flex items-center gap-1 font-semibold">
              {money(cartTotal)}
              <ShoppingBag className="h-4 w-4 opacity-80" />
            </span>
          </Link>
        </div>
      )}

      <SiteFooter />
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition ${
        active
          ? "border-primary bg-primary text-primary-foreground shadow-brand"
          : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

type MenuItem = {
  kitchen: CafeRangeId;
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  image_url: string | null;
  is_veg: boolean;
  allergens: string[] | null;
  dietary_tags: string[] | null;
};


function ItemCard({
  item,
  mods,
  favourite,
  dismissLink,
  onFavourite,
}: {
  item: MenuItem;
  mods: Modifier[];
  favourite: boolean;
  dismissLink?: () => Promise<void>;
  onFavourite: () => void;
}) {
  const cartState = useCart();
  const [open, setOpen] = useState(false);
  const actionRef=useRef<HTMLButtonElement>(null);
  const [failed,setFailed]=useState(false);
  const lines = cartState.items.filter((i) => i.menu_item_id === item.id);
  const qty = lines.reduce((a, i) => a + i.qty, 0);
  const hasMods = mods.length > 0;

  async function closeSheet() {
    setOpen(false);
    if (dismissLink) await dismissLink();
    requestAnimationFrame(() => {
      const action = actionRef.current;
      if (dismissLink) action?.scrollIntoView({ block: "center" });
      action?.focus({ preventScroll: true });
    });
  }

  function quickAdd() {
    if (hasMods) {
      setOpen(true);
      return;
    }
    cart.add({ kitchen:item.kitchen, menu_item_id: item.id, name: item.name, base_price_cents: item.price_cents });
    toast.success(`Added ${item.name}`);
  }

  function decrement() {
    const last = lines[lines.length - 1];
    if (last) cart.setQty(last.id, last.qty - 1);
  }

  return (
    <>
      <article className="c1-dish" data-selected={qty>0}>
        <div className="c1-details">
          {item.image_url && !failed && <img src={item.image_url} loading="lazy" alt="" onError={()=>setFailed(true)}/>}
          <div>
            <h3>{item.name}</h3>
            {item.description && <p>{item.description}</p>}
            {item.is_veg && <span className="c1-veg"><Leaf size={13}/> Vegetarian</span>}
          {Boolean(item.dietary_tags?.length || item.allergens?.length) && (
            <div className="mt-2 flex flex-wrap gap-1">
              {item.dietary_tags?.map((value) => (
                <span
                  key={`diet-${value}`}
                  className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800"
                >
                  {value}
                </span>
              ))}
              {item.allergens?.map((value) => (
                <span
                  key={`allergen-${value}`}
                  className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900"
                >
                  Contains {value}
                </span>
              ))}
            </div>
          )}
            {hasTwoPortions(mods) && <small>Small · Regular</small>}
            {isValueMealDeal(item.price_cents,mods) && <small>Water or squash included</small>}
          </div>
        </div>
        <div className="c1-actions">
          <strong>{hasTwoPortions(mods)?"From ":""}{money(item.price_cents)}</strong>
          <button onClick={onFavourite} className="c1-save" aria-label={favourite?`Remove ${item.name} from favourites`:`Save ${item.name}`} aria-pressed={favourite}>
            <Heart size={18} fill={favourite?"currentColor":"none"}/>
          </button>
          {qty>0 ? <div className="c1-qty">
            {lines.length > 1 ? (
              <Link to="/cart" aria-label={`Review ${item.name} options in basket`} className="grid size-11 place-items-center rounded-full">
                <Settings2 size={17}/>
              </Link>
            ) : <button aria-label={`Decrease ${item.name}`} onClick={decrement}><Minus size={16}/></button>}
            <b>{qty}</b>
            <button ref={actionRef} aria-label={`Increase ${item.name}`} onClick={quickAdd}><Plus size={16}/></button>
          </div> : <button ref={actionRef} className="c1-add" onClick={quickAdd} aria-label={`${hasMods?"Customise":"Add"} ${item.name}`}>
            {hasMods?"Customise":"Add"} <Plus size={16}/>
          </button>}
        </div>
      </article>
      {(open || dismissLink) && <CustomiseSheet item={item} mods={mods} onClose={closeSheet} />}
    </>
  );
}
