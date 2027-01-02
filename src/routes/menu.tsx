import { hasPublicMethod } from "@/lib/menu-intent";
import { MenuCheckout } from "@/components/menu-checkout";
import { CategoryFinder, type DishPanel } from "@/components/category-finder";
import { MenuOffers } from "@/components/menu-offers";
import { useTab } from "@/lib/tab";
import { DishPrint } from "@/components/dish-print";
import { loadPublicMenu, type PublicMenu } from "@/lib/public-menu";
import "@/components/menu.css";
import { CafePrint } from "@/components/cafe-print";
import { upgradeOffer } from "@/lib/upgrade-offer";
import { menuBudget, startingPrice } from "@/lib/menu-budget";
import { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetClose, SheetDescription } from "@/components/ui/sheet";
import { MenuInfo, MenuBanner, TrendingMenu } from "@/components/menu-banner";
import { createFileRoute, Link, Navigate, redirect, useHydrated, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSession } from "@/hooks/use-auth";
import { getCustomerFavourites, toggleFavourite } from "@/lib/customer-experience.functions";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { PromoBanner } from "@/components/promo-banner";
import { PromoCarousel } from "@/components/promo-carousel";
import { StoreStatus } from "@/components/store-status";
import { cart, useCart } from "@/lib/cart";
import { money } from "@/lib/format";
import {
  Plus,
  Minus,
  Search,
  Leaf,
  ShoppingBag,
  X,
  Settings2,
  Rows3,
  LayoutGrid,

  Flame,
  Snowflake,
  Tag,
  Heart,
} from "lucide-react";
import { toast } from "sonner";
import { OrderSetupGate } from "@/components/order-setup-gate";
import { useJurySession } from "@/lib/jury-session";
import { describeContext, orderContext, useOrderContext } from "@/lib/order-context";
import { ServiceChoice } from "@/components/service-choice";
import { useStoreStatus } from "@/hooks/use-store-status";
import { CustomiseSheet, type Modifier } from "@/components/menu-customise";
import { parseCafeRange, hasTwoPortions, isValueMealDeal, type CafeRangeId } from "@/lib/cafe-ranges";
import { availableSections, legacySections, parseSection, sections, type Section } from "@/lib/menu-sections";
import { formatCount, matchesMenuQuery } from "@/lib/menu-discovery";
import { localBusinessJsonLd } from "@/lib/nap";
import { breadcrumbJsonLd, canonicalLink, jsonLdScript, seoMeta, webPageJsonLd } from "@/lib/seo";

const title = "Halal Breakfast, Lunch & Café Menu in St Albans | Café 1";
const description =
  "Browse Café 1's St Albans menu: halal breakfast, Desi dishes, omelettes, curries, sandwiches, paninis, jackets, coffee and more. Order online.";
const PUBLIC_MENU_STALE_TIME_MS = 60_000;

const emptyMenu: PublicMenu = { cats: [], items: [], mods: [], unavailable: false };

type MenuSearch = {
  juror?: boolean;
  brand?: CafeRangeId;
  category?: Section;
  dish?: string;
  offers?: boolean;
  kiosk?: boolean;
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
  beforeLoad: ({search}) => {
    if (search.juror) throw redirect({to:"/jury-menu",search:{code:undefined,room:undefined},replace:true});
  },
  loader: loadPublicMenu,
  validateSearch: (s: Partial<Record<keyof MenuSearch, unknown>>): MenuSearch => ({
    kiosk: s.kiosk === true || s.kiosk === "true" ? true : undefined,
    offers: s.offers === true || s.offers === "true" ? true : undefined,
    juror: s.juror === true || s.juror === "true" ? true : undefined,
    // Old app versions used dish as free text. Never search by name for a broken ID.
    dishId: parseDishId(s.dishId),
    dish: s.dishId === undefined && typeof s.dish === "string" ? s.dish.slice(0,120) : undefined,
    brand: parseCafeRange(s.brand),
    category: parseSection(s.category),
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
  component: MenuEntry,
});

function MenuEntry() {
  const jury = useJurySession();
  const context = useOrderContext();
  const session = useTab();
  if (jury) return <Navigate to="/jury-menu" search={{code:undefined,room:undefined}} replace />;
  if (session?.judicial) return <Navigate to="/judges" replace />;
  if(!hasPublicMethod(context)) return <StartOrder/>;
  return <MenuPage />;
}

function StartOrder(){
  const hydrated=useHydrated();
  const {settings,status}=useStoreStatus();
  const {kiosk}=Route.useSearch();
  return <div className="c1-menu">
    <SiteHeader/>
    <main className="c1-start">
      <div className="c1-start-hero">
        <div><p>CAFÉ 1 · ST ALBANS</p><h1 tabIndex={-1}>How would you like your order?</h1></div>
        <div aria-hidden="true"><CafePrint section="breakfast"/><CafePrint section="drinks"/></div>
      </div>
      <div className="c1-start-body">
        <ServiceChoice disabled={!hydrated} choose={method=>{
          orderContext.set({...method,schedule_mode:!status.open && settings?.allow_preorder_when_closed?"scheduled":"asap"});
          if(!kiosk)requestAnimationFrame(()=>document.querySelector<HTMLElement>(".c1-cover h1")?.focus({preventScroll:true}));
        }}/>
        <p className="mt-5 text-sm text-muted-foreground" role="status">{hydrated?"Choose a service to open the menu. You can change it and select a time at checkout.":"Getting the menu ready…"}</p>
        <div className="mt-3"><StoreStatus/></div>
      </div>
    </main>
    <SiteFooter/>
  </div>;
}

function MenuPage() {
  const {status}=useStoreStatus();
  const initialMenu = Route.useLoaderData() as PublicMenu;
  const { brand, category, deals, dish, dishId, offers, kiosk } = Route.useSearch();
  const selected = category ?? (brand && dishId === undefined ? legacySections[brand] : undefined);
  const navigate = useNavigate({ from: "/menu" });
  const ctx = useOrderContext();
  const [gateOpen, setGateOpen] = useState(false);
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

  const [sortDishes,sortBy]=useState("menu");
  const [q, setQ] = useState(dish ?? "");
  const [compact, setCompact] = useState(false);
  const [savedOnly,setSavedOnly] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [vegOnly, setVegOnly] = useState(false);
  const [temp, setTemp] = useState<"any" | "hot" | "cold">("any");
  const [under5, setUnder5] = useState(false);
  const [excludedAllergen, setExcludedAllergen] = useState("");
  const [dietaryTag, setDietaryTag] = useState("");
  const [added, setAdded] = useState<string>();
  const { user } = useSession();
  const loadFavourites = useServerFn(getCustomerFavourites);
  const saveFavourite = useServerFn(toggleFavourite);
  const [favourites, setFavourites] = useState<Set<string>>(new Set());
  const cartState = useCart();

  const cartCount = cartState.items.reduce((a, i) => a + i.qty, 0);
  const cartTotal = cartState.items.reduce((a, i) => a + i.qty * i.price_cents, 0);
  useEffect(() => {
    if (!user) {
      setSavedOnly(false);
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

  const budget = useMemo(()=>menuBudget(q),[q]);
  const offerings = useMemo(()=>{
    const byDish = new Map<string,PublicMenu["mods"]>();
    const byCategory = new Map<string,PublicMenu["mods"]>();
    for (const mod of data.mods) {
      const key = mod.item_id ?? mod.category_id;
      if(!key) continue;
      const bucket = mod.item_id ? byDish : byCategory;
      const rows = bucket.get(key) ?? [];
      rows.push(mod);
      bucket.set(key, rows);
    }
    const order = new Map(data.mods.map((m,index)=>[m.id,index]));
    return new Map(data.items.map(item=>{
      const mods = [...(byDish.get(item.id)??[]), ...(byCategory.get(item.category_id??"")??[])]
        .sort((a,b)=>(order.get(a.id)??0)-(order.get(b.id)??0));
      return [item.id,{ mods, price:startingPrice(item.price_cents,mods), deal:isValueMealDeal(item.price_cents,mods) }] as const;
    }));
  },[data]);
  // Both searches start from the same dietary and allergy exclusions. Category
  // navigation may leave a search or deals view, but never clears these filters.
  const eligible = useMemo(() => data.items.filter((i) => {
      if (vegOnly && !i.is_veg) return false;
      if (i.juror_menu) return false;


      const offer = offerings.get(i.id);
      if (!offer) return false;
      if (savedOnly && !favourites.has(i.id)) return false;
      if (temp === "hot" && !i.needs_cooking) return false;
      if (temp === "cold" && i.needs_cooking) return false;
      if (under5 && (offer.price===null || offer.price >= 500)) return false;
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
      return true;
    }), [data, offerings, savedOnly, favourites, vegOnly, temp, under5, excludedAllergen, dietaryTag]);
  const filtered = useMemo(() => {
    const matches = eligible.filter(i=>{
      const offer = offerings.get(i.id);
      if (!offer || (deals && !offer.deal)) return false;
      if (budget.limit !== undefined && (offer.price===null || offer.price>budget.limit)) return false;
      return matchesMenuQuery(i, budget.text, sections[i.section]+" "+i.sourceCategory);
    });
    const items = selected ? matches.filter(i => i.section === selected) : matches;
    const cats = availableSections(items).map(id=>({id,name:sections[id]}));
    return { cats, items, otherMatches: matches.length - items.length };
  }, [eligible, offerings, budget, selected, deals]);

  const linkedItem = linked ? filtered?.items.find(item => item.id === dishId && (!brand || item.kitchen === brand)) : undefined;

  function dismissDish() {
    return navigate({ search: { category:category ?? linkedItem?.section, deals,kiosk:kioskView }, replace: true, resetScroll: false });
  }

  function clearFilters() {
    resetLocal();
    void navigate({search: {kiosk:kioskView}, replace: linked, resetScroll:false});
  }
  function resetLocal() {
    setQ("");
    setAdded(undefined);
    setSavedOnly(false);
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

  const stickyBarRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLElement | null>(null);
  const [filterOpen,setFilterOpen]=useState(false);
  const tab = useTab();
  useEffect(() => {
    try { setCompact(localStorage.getItem("cafe1-menu-layout")==="list"); } catch { /* optional preference */ }
  }, []);
  function toggleLayout() {
    resultsTop();
    setCompact(!compact);
    try { localStorage.setItem("cafe1-menu-layout",compact?"cards":"list"); } catch { /* keep in memory */ }
  }
  const activeFilters=[savedOnly,vegOnly,under5,temp!=="any",excludedAllergen,dietaryTag].filter(Boolean).length;
  const available = useMemo(() => availableSections(data.items), [data]);
  const hasDeals = eligible.some(i=>offerings.get(i.id)?.deal);
  useEffect(()=>{
    const rail=railRef.current;
    const current=rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if(rail && current) rail.scrollLeft=current.offsetLeft-(rail.clientWidth-current.offsetWidth)/2;
  },[selected, deals, available]);
  const justAdded = data.items.find(i=>i.id===added && cartState.items.some(line=>line.menu_item_id===i.id));
  const includesDrink = !!justAdded && cartState.items.some(line=>line.menu_item_id===justAdded.id &&
    line.modifiers.some(m=>/^(chips|crisps?)\s*&/i.test(m.name)));
  function expandSearch() {
    resultsTop();
    void navigate({search:{deals,kiosk:kioskView},resetScroll:false});
  }
  function changeSection() {
    setQ("");

    setAdded(undefined);
    resultsTop();
  }
  function resultsTop(){
    const bar=stickyBarRef.current;
    if(!bar)return;
    const top=parseFloat(getComputedStyle(bar).top)||0;
    const origin=bar.previousElementSibling?.getBoundingClientRect().bottom;
    if(origin!==undefined && origin<top) window.scrollBy({top:origin-top,behavior:"instant"});
  }
  const kioskView = kiosk && !tab && !user ? true : undefined;
  const [panel,setPanel] = useState<DishPanel>(()=>kioskView && !selected && !deals && !linked && !offers && !dish ? "index" : null);
  function openSection(e:React.MouseEvent, section:DishPanel) {
    if(e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return;
    changeSection();
    setPanel(section);
  }
  const categories = <>
    <Link to="/menu" search={{kiosk:kioskView}} onClick={e=>openSection(e,"all")} activeOptions={{exact:true}} resetScroll={false} aria-current={!selected&&!deals?"page":undefined}>All dishes</Link>
    {hasDeals && <Link to="/menu" search={{deals:true,kiosk:kioskView}} onClick={e=>openSection(e,"deals")} activeOptions={{exact:true}} resetScroll={false} aria-current={deals?"page":undefined}>Meals up to £6</Link>}
    {available.map(id=><Link key={id} to="/menu" search={{category:id,kiosk:kioskView}} onClick={e=>openSection(e,id)} activeOptions={{exact:true}} resetScroll={false} aria-current={selected===id?"page":undefined}>
      <CafePrint section={id}/><span>{sections[id]}</span>
    </Link>)}
  </>;
  return (
    <div className="c1-menu" data-compact={compact} data-kiosk={kioskView}>
      <SiteHeader menuBasket={cartCount > 0 && (
        <Link to="/cart" className="c1-header-basket xl:hidden">
          <span className="c1-header-count">{cartCount}</span>
          <span>View basket</span>
          <strong>{money(cartTotal)}</strong>
        </Link>
      )} />

      <div className="c1-width">
        <PromoBanner />
        <MenuBanner section={selected} title={deals ? "Meal deals" : selected ? sections[selected] : "Café 1 menu"}>
          <button className="c1-order" onClick={()=>setGateOpen(true)}>
            {ctx?describeContext(ctx,status.open):"Order options"} <span>{ctx?"Change":"→"}</span>
          </button>
          <StoreStatus />
        </MenuBanner>
        <div className="c1-service">
          <div className="c1-tabs">
            <Link to="/menu" search={{kiosk:kioskView}} resetScroll={false} onClick={changeSection}
              aria-current={!selected&&!deals?"page":undefined}>Menu</Link>
            {!tab && <MenuOffers initialOpen={offers} hasDeals={hasDeals} onSelect={changeSection}/>}
            {!tab && <TrendingMenu catalogue={data.items} eligible={eligible} kiosk={kioskView}
              price={id=>offerings.get(id)?.price??null}
              showDish={dishId=>{changeSection();void navigate({search:{dishId,kiosk:kioskView},resetScroll:false})}}
              showSection={category=>{changeSection();void navigate({search:{category,kiosk:kioskView},resetScroll:false})}}/>}
          </div>
          <div><MenuInfo/></div>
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
      </div>
      <OrderSetupGate
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        dismissible
      />

      <div aria-hidden="true" />
      <div className="c1-dock" ref={stickyBarRef}>
        <div className="c1-width">
          <div className="c1-tools">
            {available.length>0 && <CategoryFinder items={eligible} offerings={offerings} select={changeSection}
              current={selected} deals={deals} hasDeals={hasDeals} kiosk={kioskView}
              panel={panel} setPanel={setPanel}
              quickAdd={item=>addSimple(item,cartState.items.filter(line=>line.menu_item_id===item.id))}
              filtered={activeFilters>0} basketCount={cartCount} basketTotal={cartTotal}
              onAdded={id=>{
                setAdded(id);
                if(!filtered.items.some(item=>item.id===id)) toast.success("Added to your basket");
              }} />}
            <div className="c1-find">
              <Search size={19}/>
              <input ref={searchRef} aria-label="Search the menu" placeholder="Search" value={q} maxLength={120}
                onKeyDown={e=>{if(e.nativeEvent.isComposing) return;
                  if(e.key==="Escape"){setQ("");resultsTop()}
                  if(e.key==="Enter"){
                    e.currentTarget.blur();
                    if(!filtered.items.length && filtered.otherMatches) expandSearch();
                    else resultsTop();
                  }}}
                enterKeyHint="search" onChange={e=>{resultsTop();setAdded(undefined);setQ(e.target.value)}}/>
              {q && <button aria-label="Clear search" onClick={()=>{resultsTop();setQ("");searchRef.current?.focus()}}><X size={18}/></button>}
            </div>

            <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
              <SheetTrigger className="c1-tool" aria-label="Filters"><Settings2 size={19}/><span>Filters</span>{activeFilters>0 && <b>{activeFilters}</b>}</SheetTrigger>
              <SheetContent className="c1-panel">
                <SheetTitle className="font-display text-3xl">Filters</SheetTitle>
                <SheetDescription className="my-3">Narrow down the menu.</SheetDescription>
                <div className="flex flex-wrap gap-2">
            {user && <FilterChip active={savedOnly} onClick={()=>setSavedOnly(v=>!v)} icon={<Heart size={16}/>}>My favourites</FilterChip>}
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
                <p className="my-4 text-sm">Try “pasta under £7” in search. Starting prices include required choices. Extras and delivery can cost more.</p>
                <p className="my-4 text-sm">For allergy advice, call the café before ordering on <a className="underline" href="tel:+441727753228">01727 753228</a>.</p>
                <div className="flex flex-wrap gap-3">
                  <SheetClose className="c1-order" onClick={resultsTop}>Show {formatCount(filtered?.items.length??0,"item")}</SheetClose>
                  <button className="c1-text" onClick={clearFilters}>Reset all</button>
                </div>
              </SheetContent>
            </Sheet>
            <button type="button" className="c1-tool c1-layout" aria-label="Compact list" aria-pressed={compact}
              title={compact?"Show full menu cards":"Show compact list"} onClick={toggleLayout}>
              {compact?<LayoutGrid size={18}/>:<Rows3 size={18}/>}<span>{compact?"Cards":"List"}</span>
            </button>
            <span className="c1-count" aria-live="polite">{formatCount(filtered?.items.length??0,"item")}</span>
            {activeFilters>0 && <button className="c1-reset" onClick={()=>{resultsTop();clearFilters()}}>Reset</button>}
          </div>
          {available.length ? <div className="c1-mobile-index">
            <nav aria-label="Food categories" className="c1-categories" ref={railRef}>{categories}</nav>
          </div>:null}
        </div>
      </div>
      <div className="c1-width c1-body">
        <aside className="c1-side">
          <p className="c1-kicker">Browse the menu</p>
          <nav aria-label="Menu categories" className="c1-index">{categories}</nav>
        </aside>
        <div className="min-w-0">
          {(activeFilters>0||budget.amount!==undefined)&&<div className="c1-applied" aria-label="Active filters" role="group">
            {budget.amount!==undefined && <button onClick={()=>setQ(budget.text)}>{budget.inclusive?"Up to":"Under"} {money(budget.amount)} <X size={14}/></button>}
            {under5 && <button onClick={()=>setUnder5(false)}>Under £5 <X size={14}/></button>}
            {savedOnly && <button onClick={()=>setSavedOnly(false)}>My favourites <X size={14}/></button>}
            {vegOnly && <button onClick={()=>setVegOnly(false)}>Vegetarian <X size={14}/></button>}
            {temp!=="any" && <button onClick={()=>setTemp("any")}>{temp==="hot"?"Hot food":"Cold & drinks"} <X size={14}/></button>}
            {dietaryTag && <button onClick={()=>setDietaryTag("")}>{dietaryTag} <X size={14}/></button>}
            {excludedAllergen && <button onClick={()=>setExcludedAllergen("")}>Exclude {excludedAllergen} <X size={14}/></button>}
            {(budget.amount!==undefined||under5)&&<p>Starting prices include required choices. Extras and delivery may cost more.</p>}
            {excludedAllergen && <p>Filters use listed ingredients only. Ask the café about changes and cross-contact.</p>}
          </div>}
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
                {q ? `Nothing matches “${q}”.` : savedOnly ? "No saved dishes match these filters." : "No matching items are available just now."}
              </p>
              {selected && filtered.otherMatches > 0 && (
                <button className="c1-order mt-4" onClick={expandSearch}>
                  Show {formatCount(filtered.otherMatches, "match", "matches")} across all categories
                </button>
              )}
              <button
                onClick={()=>{setQ("");setAdded(undefined);void navigate({search:{kiosk:kioskView},resetScroll:false});resultsTop()}}
                className="mt-4 min-h-11 rounded-full border border-border px-4 py-1.5 text-sm font-medium hover:border-primary hover:text-primary"
              >
                {activeFilters ? "All categories with these filters" : "Show all dishes"}
              </button>
            </div>
          )}

          {selected && q.trim() && filtered.otherMatches>0 && filtered.items.length>0 &&
            <button className="c1-text mb-2 underline" onClick={expandSearch}>
              Show {formatCount(filtered.otherMatches,"more match","more matches")} in other categories
            </button>}
          {!!filtered?.items.length&&<label className="mb-3 flex min-h-11 flex-wrap items-center justify-end gap-2 text-sm font-medium">Sort within each group
           <select value={sortDishes} onChange={e=>sortBy(e.target.value)} className="min-h-11 rounded-xl border bg-background px-3"><option value="menu">Menu order</option><option value="name">Name A–Z</option><option value="price">Lowest starting price</option></select></label>}
          {filtered?.cats.map((cat) => {
            const items = filtered.items.filter((i) => i.section === cat.id);
            if(sortDishes==="name") items.sort((a,b)=>a.name.localeCompare(b.name,"en-GB"));
            if(sortDishes==="price") items.sort((a,b)=>(offerings.get(a.id)?.price??Infinity)-(offerings.get(b.id)?.price??Infinity));
            if (!items.length) return null;
            const groups = new Map<string, typeof items>();
            for (const it of items) {
              const key = it.group_label || (cat.id === "drinks" && /^(hot drinks|soft drinks|milkshakes|iced drinks|mocktails)$/i.test(it.sourceCategory) ? it.sourceCategory : "");
              if (!groups.has(key)) groups.set(key, []);
              groups.get(key)!.push(it);
            }
            return (
              <section
                key={cat.id}
                id={`cat-${cat.id}`}
                className="c1-section" tabIndex={-1}
              >
                <div className="c1-chapter">
                  <CafePrint section={cat.id}/>
                  <h2 className="font-display text-2xl font-bold sm:text-3xl">{cat.name}</h2>
                  <span className="text-xs text-muted-foreground">
                    {formatCount(items.length, "item")}
                  </span>
                </div>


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
                          item={i}
                          onAdded={()=>setAdded(i.id)}
                          next={justAdded?.id===i.id && (
                            <nav aria-label="Complete your order" className="c1-next">
                              <span role="status">{justAdded.name} · {cartState.items.filter(line=>line.menu_item_id===i.id).reduce((sum,line)=>sum+line.qty,0)} in basket</span>
                              {!includesDrink && justAdded.section!=="drinks" && justAdded.section!=="desserts" && available.includes("drinks") &&
                                <Link to="/menu" search={{category:"drinks",kiosk:kioskView}} onClick={changeSection}>Add a drink</Link>}
                              {justAdded.section!=="desserts" && available.includes("desserts") &&
                                <Link to="/menu" search={{category:"desserts",kiosk:kioskView}} onClick={changeSection}>Desserts</Link>}
                              <Link to="/cart">Edit basket →</Link>
                            </nav>
                          )}
                          dismissLink={i.id === linkedItem?.id ? dismissDish : undefined}
                          favourite={favourites.has(i.id)}
                          onFavourite={() => void changeFavourite(i.id)}
                          mods={offerings.get(i.id)!.mods}
                          price={offerings.get(i.id)!.price}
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
          {cartCount===0 ? <p>Choose a dish to start your order.</p> :
            <><div className="c1-lines"><section>
                {cartState.items.map(line=><div key={line.id}>
                  <span>{line.qty} × {line.name}<small>{line.modifiers.map(m=>m.name).join(", ")}</small>
                  {line.notes && <small>“{line.notes}”</small>}</span>
                  <b>{money(line.price_cents*line.qty)}</b>
                </div>)}
              </section></div>
              <Link to="/cart" className="c1-order">View basket <b>{money(cartTotal)}</b></Link></>}
        </aside>
      </div>
      <MenuCheckout count={cartCount} total={cartTotal} canBrowse={available.length>0} />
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
  sourceCategory: string;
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


function addSimple(item: MenuItem, lines:ReturnType<typeof cart.get>["items"]) {
  if(lines.some(line=>line.notes || line.modifiers.length))return "review" as const;
  const problem = cart.add({ kitchen:item.kitchen, menu_item_id: item.id, name: item.name, base_price_cents: item.price_cents });
  if(problem){toast.error(problem);return "blocked" as const}
  return "added" as const;
}

function ItemCard({
  item,
  price,
  mods,
  favourite,
  onAdded,
  next,
  dismissLink,
  onFavourite,
}: {
  item: MenuItem;
  price: number | null;
  mods: Modifier[];
  favourite: boolean;
  onAdded: () => void;
  next: React.ReactNode;
  dismissLink?: () => Promise<void>;
  onFavourite: () => void;
}) {
  const cartState = useCart();
  const [open, setOpen] = useState(false);
  const actionRef=useRef<HTMLButtonElement>(null);
  const lines = cartState.items.filter((i) => i.menu_item_id === item.id);
  const qty = lines.reduce((a, i) => a + i.qty, 0);
  const hasMods = mods.length > 0;
  const fromPrice = hasTwoPortions(mods) || price !== item.price_cents;
  const upgrade = price === null ? undefined : upgradeOffer(mods);
  const offer = useRef<HTMLDivElement>(null);
  const showNext=!!next;
  useEffect(()=>{
    if(!showNext) return;
    const frame = requestAnimationFrame(()=>offer.current?.scrollIntoView({block:"nearest"}));
    return ()=>cancelAnimationFrame(frame);
  },[showNext]);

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
    const result = hasMods ? "review" : addSimple(item, lines);
    if (result === "review") setOpen(true);
    if (result === "added") onAdded();
  }

  function decrement() {
    const last = lines[lines.length - 1];
    if (last) cart.setQty(last.id, last.qty - 1);
  }

  return (
    <>
      <article className="c1-dish" data-selected={qty>0}>
        <div className="c1-details">
          <DishPrint category={item.sourceCategory} name={item.name} photo={item.image_url}/>
          <div>
            <h3>{item.name}</h3>
            {item.description && <p>{item.description}</p>}
            {item.is_veg && <span className="c1-veg"><Leaf size={13}/> Vegetarian</span>}
          {Boolean(item.dietary_tags?.length || item.allergens?.length) && (
            <div className="mt-2 flex flex-wrap gap-1">
              {item.dietary_tags?.map((value) => (
                <span
                  key={`diet-${value}`}
                  className="c1-tag"
                >
                  {value}
                </span>
              ))}
              {item.allergens?.map((value) => (
                <span
                  key={`allergen-${value}`}
                  className="c1-contains"
                >
                  Contains {value}
                </span>
              ))}
            </div>
          )}
            {upgrade && <small className="c1-offer">{upgrade.meal ? "Make it a meal" : "Extras"} from +{money(upgrade.price)}</small>}
            {hasTwoPortions(mods) && <small>Small · Regular</small>}
            {isValueMealDeal(item.price_cents,mods) && <small>Water or squash included</small>}
          </div>
        </div>
        <div className="c1-actions">
          <strong>{price===null?"Check options":(fromPrice?"From ":"")+money(price)}</strong>
          {!hasMods && !qty && <button className="c1-notes" onClick={()=>setOpen(true)} aria-label={"Notes and allergy information for "+item.name}>Details</button>}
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
        {next && <div className="c1-follow" ref={offer}>{next}</div>}
      </article>
      {(open || dismissLink) && <CustomiseSheet item={item} mods={mods} onAdded={onAdded} onClose={closeSheet} />}
    </>
  );
}
