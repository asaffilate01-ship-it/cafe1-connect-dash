import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CAFE_RANGES, type CafeRangeId } from "@/lib/cafe-ranges";
import { money } from "@/lib/format";
import { cart, useCart } from "@/lib/cart";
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
export function MenuBanner({
  selected,
  available,
}: {
  selected?: CafeRangeId;
  available: Set<CafeRangeId>;
}) {
  const { data } = useQuery({
    queryKey: ["cafe1-popular-public"],
    queryFn: () =>
      callOperationsRpc<string[]>(supabase, "cafe1_public_favourites"),
    retry: false,
    staleTime: 3600000,
  });
  const current = CAFE_RANGES.find((b) => b.id === selected) ?? CAFE_RANGES[0];
  return (
    <section className="mb-4">
      <div className="grid overflow-hidden rounded-[2rem] bg-[#302019] text-[#fff7e9] md:grid-cols-[1.3fr_1fr]">
        <div className="self-center p-6 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-amber-200">
            St Albans · Bricket Road
          </p>
          <p className="mt-3 font-display text-4xl font-bold leading-none sm:text-6xl">
            {current.name}
          </p>
          <p className="mt-3">{current.detail}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <Link
              className="rounded-full bg-[#fff7e9] px-4 py-3 font-semibold text-stone-900"
              to="/menu"
              search={{}}
            >
              All food & drinks
            </Link>
            <Link
              className="rounded-full border px-4 py-3"
              to="/jury-menu"
              search={{ code: undefined, room: undefined }}
            >
              Jury only
            </Link>
            <a className="rounded-full border px-4 py-3" href="/judges">
              Judges’ room
            </a>
          </div>
        </div>
        <img
          className="h-36 w-full object-cover md:h-full md:max-h-80"
          src={food}
          alt="Breakfast and lunch at Café 1"
        />
      </div>
      <nav
        aria-label="Explore the menu"
        className="flex snap-x gap-3 overflow-x-auto py-3"
      >
        {CAFE_RANGES.filter((r) => available.has(r.id)).map((r) => (
          <Link
            key={r.id}
            to="/menu"
            search={{ brand: r.id }}
            aria-current={r.id === selected ? "page" : undefined}
            className="flex w-32 shrink-0 snap-start flex-col items-center justify-center rounded-2xl border bg-white p-2 text-center text-xs font-bold text-stone-900 aria-current:border-red-700"
          >
            {artwork[r.id] && (
              <img
                src={"/brands/" + artwork[r.id] + ".webp"}
                alt=""
                className="h-16 w-full object-contain"
              />
            )}
            {r.name}
          </Link>
        ))}
      </nav>
      <details className="mb-2 rounded-xl bg-stone-100 p-3 text-sm text-stone-950">
        <summary className="cursor-pointer font-semibold">What St Albans is searching for</summary>
        <p className="mt-2">Curry · Coffee · Breakfast · Burgers · Matcha · Pasta</p>
        <p className="mt-1 text-xs">Among 24 food and drink terms checked in St Albans. Local Google Ads estimates via OpenSEO, December 2026. Availability varies.</p>
      </details>
      {data?.length ? (
        <p className="mb-2 text-sm">
          <strong>Popular in St Albans over the last 30 days</strong> ·{" "}
          {data.join(" · ")}
        </p>
      ) : null}
      <details className="rounded-xl border p-3 text-sm">
        <summary className="cursor-pointer font-semibold">
          Loyalty rewards & allergy information
        </summary>
        <p className="my-2">
          Sign in to earn points on eligible paid orders.{" "}
          {REWARD_TIERS.map((r) => r.points + " points for " + r.label).join(
            " · ",
          )}
        </p>
        <p>
          Ask our team about ingredients, allergens and cross-contact before
          ordering. Missing information does not mean a dish is allergen-free.{" "}
          <a className="underline" href="tel:+441727753228">
            01727 753228
          </a>
        </p>
      </details>
    </section>
  );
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
