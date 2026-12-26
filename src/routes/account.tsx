import { REWARD_TIERS } from "@/lib/loyalty-tiers";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSession } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/site-header";
import { money } from "@/lib/format";
import { useEffect, useState } from "react";
import { useJurySession } from "@/lib/jury-session";
import { useTab } from "@/lib/tab";
import { RotateCcw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Your account — Cafe1" },
      { name: "description", content: "See your recent Cafe1 orders and manage your account." },
      { property: "og:title", content: "Your account — Cafe1" },
      {
        property: "og:description",
        content: "See your recent Cafe1 orders and manage your account.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Account,
});

function Account() {
  const { user, loading } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth", search: { next: "/account" } });
  }, [loading, user, navigate]);

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["my-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select(
          "loyalty_points, lifetime_points, full_name, drink_stamps, free_drinks_available, free_drinks_redeemed",
        )
        .eq("id", user!.id)
        .maybeSingle();
      return data;
    },
  });

  const [page, setPage] = useState(0);
  const [lookup, setLookup] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const tab = useTab();
  const jury = useJurySession();
  const {
    data: orders,
    isLoading: ordersLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["my-orders", user?.id, page, orderNumber],
    enabled: !!user,
    queryFn: async () => {
      let query = supabase
        .from("orders")
        .select(
          "id, order_number, total_cents, status, created_at, type, order_items(id, menu_item_id, name, qty, notes)",
        )
        .eq("customer_id", user!.id);
      if (orderNumber) query = query.eq("order_number", Number(orderNumber));
      const { data, error } = await query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(page * 10, page * 10 + 10);
      if (error) throw error;
      return data ?? [];
    },
  });
  function showPage(next: number) {
    setPage(next);
    document.getElementById("history")?.focus();
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 pt-6 pb-28">
        <h1 className="font-display text-4xl font-bold">Your account</h1>
        <a
          href="#history"
          className="inline-flex min-h-11 items-center font-bold text-primary underline"
        >
          Order history ↓
        </a>
        {user && <p className="mt-1 text-muted-foreground">{user.email}</p>}
        <div className="mt-3">
          <button
            onClick={() => supabase.auth.signOut().then(() => navigate({ to: "/" }))}
            className="text-sm text-primary hover:underline"
          >
            Sign out
          </button>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
            <p className="text-xs uppercase tracking-wider text-primary/80">Loyalty points</p>
            <p className="mt-1 font-display text-4xl font-bold text-primary">
              {profile?.loyalty_points ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Earn 1 point per £1 spent, then spend them at checkout.
            </p>
            <ul className="mt-3 space-y-1 text-xs">
              {REWARD_TIERS.map((t) => {
                const unlocked = (profile?.loyalty_points ?? 0) >= t.points;
                return (
                  <li
                    key={t.points}
                    className={`flex items-center justify-between rounded-lg px-2 py-1 ${unlocked ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground"}`}
                  >
                    <span>{t.points} points</span>
                    <span>{unlocked ? `${t.label} — ready` : t.label}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Member perks</p>
            <p className="mt-1 font-display text-2xl font-bold">Exclusive offers</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Personal discounts are available on request and applied automatically at checkout once
              approved.
            </p>
          </div>
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 sm:col-span-2">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-wider text-primary/80">
                Coffee &amp; tea card
              </p>
              <p className="text-xs font-semibold text-primary">{profile?.drink_stamps ?? 0}/10</p>
            </div>
            <div className="mt-3 flex gap-1.5">
              {Array.from({ length: 10 }, (_, n) => (
                <span
                  key={n}
                  className={`h-3 flex-1 rounded-full ${n < (profile?.drink_stamps ?? 0) ? "bg-primary" : "bg-primary/20"}`}
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Buy 10 coffees or teas and your 11th is free — applied automatically at checkout.
              {(profile?.free_drinks_available ?? 0) > 0 &&
                ` You have ${profile?.free_drinks_available} free drink${(profile?.free_drinks_available ?? 0) > 1 ? "s" : ""} waiting!`}
            </p>
          </div>
        </div>

        <h2
          id="history"
          tabIndex={-1}
          className="mt-8 scroll-mt-24 font-display text-2xl font-bold"
        >
          Order history
        </h2>
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(0);
            setOrderNumber(lookup.replace("#", ""));
          }}
        >
          <input
            type="search"
            inputMode="numeric"
            pattern="#?[0-9]{1,10}"
            placeholder="Order number"
            aria-label="Order number"
            value={lookup}
            onChange={(e) => {
              setLookup(e.target.value);
              if (!e.target.value) {
                setPage(0);
                setOrderNumber("");
              }
            }}
            className="h-11 min-w-0 flex-1 rounded-xl border bg-card px-3"
          />
          <button className="min-h-11 rounded-xl bg-primary px-4 font-bold text-primary-foreground">
            Find
          </button>
          {orderNumber && (
            <button
              type="button"
              className="min-h-11 px-2 underline"
              onClick={() => {
                setOrderNumber("");
                setLookup("");
                setPage(0);
              }}
            >
              Show all
            </button>
          )}
        </form>
        {isError && (
          <p role="alert">
            Couldn’t load your order history.{" "}
            <button className="min-h-11 underline" onClick={() => refetch()}>
              Try again
            </button>
          </p>
        )}
        <span className="sr-only" role="status" aria-live="polite">
          {profileLoading || ordersLoading ? "Loading your account" : ""}
        </span>
        {ordersLoading && (
          <ul className="mt-4 space-y-3" aria-hidden="true">
            {Array.from({ length: 3 }, (_, n) => (
              <li
                key={n}
                className="flex items-center justify-between rounded-2xl border border-border bg-card p-4"
              >
                <div className="space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <div className="space-y-2 text-right">
                  <Skeleton className="ml-auto h-4 w-16" />
                  <Skeleton className="ml-auto h-3 w-20" />
                </div>
              </li>
            ))}
          </ul>
        )}
        <ul className="mt-4 space-y-3">
          {(orders ?? []).slice(0, 10).map((o) => (
            <li key={o.id} className="relative">
              <Link
                to="/order/$orderId"
                params={{ orderId: o.id }}
                className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 hover:border-primary"
              >
                <div>
                  <p className="font-semibold">
                    #{o.order_number} · {o.type}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {new Date(o.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{money(o.total_cents)}</p>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    {o.status.replace(/_/g, " ")}
                  </p>
                </div>
              </Link>
              {!!o.order_items?.length && !jury && !tab && (
                <details className="rounded-xl bg-card px-3">
                  <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-primary">
                    <RotateCcw className="size-4" /> Order again · review dishes
                  </summary>
                  <p className="text-sm">
                    Choose each dish at today’s price. Select options and enter allergy notes again.
                  </p>
                  {o.order_items.map((line) => (
                    <div
                      key={line.id}
                      className="flex items-center justify-between gap-3 border-t py-2"
                    >
                      <div className="min-w-0 break-words">
                        {line.qty} × {line.name}
                        {line.notes && (
                          <p className="text-sm text-muted-foreground">{line.notes}</p>
                        )}
                      </div>
                      {line.menu_item_id ? (
                        <Link
                          to="/menu"
                          search={{ dishId: line.menu_item_id }}
                          aria-label={"Choose " + line.name}
                          className="inline-flex min-h-11 shrink-0 items-center font-bold text-primary underline"
                        >
                          Choose →
                        </Link>
                      ) : (
                        <span>Unavailable</span>
                      )}
                    </div>
                  ))}
                </details>
              )}
            </li>
          ))}
          {!ordersLoading && orders && orders.length === 0 && (
            <li className="text-muted-foreground">
              {orderNumber ? "No order found with that number." : "No orders yet."}
            </li>
          )}
        </ul>
        {(page > 0 || (orders?.length ?? 0) > 10) && (
          <nav aria-label="Order history pages" className="flex items-center justify-between gap-2">
            <button
              disabled={!page}
              onClick={() => showPage(page - 1)}
              className="min-h-11 font-bold disabled:opacity-50"
            >
              ← Newer
            </button>
            <span>Page {page + 1}</span>
            <button
              disabled={(orders?.length ?? 0) <= 10}
              onClick={() => showPage(page + 1)}
              className="min-h-11 font-bold disabled:opacity-50"
            >
              Older →
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
