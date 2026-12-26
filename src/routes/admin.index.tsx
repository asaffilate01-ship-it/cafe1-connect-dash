import { orderMatches } from "@/lib/order-finder";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AdminNav } from "@/components/admin-nav";
import { RequireRole } from "@/components/require-role";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useRoles } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import {
  updateOrderStatus,
  markPaidManually,
  assignDriver,
  listDrivers,
  cancelTabOrder,
  settleTabOrder,
} from "@/lib/orders.functions";
import { refundOrder } from "@/lib/payments.functions";
import { money } from "@/lib/format";
import { askPrompt } from "@/lib/confirm";
import { toast } from "sonner";
import { Printer, Check, AlertTriangle } from "lucide-react";
import { useAlertOnIncrease, useNotificationPermission } from "@/hooks/use-order-alerts";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isOutstandingOrder, OUTSTANDING_PAYMENT_STATUSES } from "@/lib/outstanding-orders";
import {
  MARK_PAID_LABELS,
  MARK_PAID_METHODS,
  markPaidRoute,
  type MarkPaidMethod,
} from "@/lib/mark-paid";

type OrderRow = {
  id: string;
  order_number: number;
  status: string;
  payment_status: string;
  type: string;
  total_cents: number;
  customer_name: string;
  customer_phone: string;
  created_at: string;
  scheduled_for: string | null;
  schedule_mode: string | null;
  driver_id: string | null;
  account_id: string | null;
  courier_provider: string | null;
  courier_external_id: string | null;
  courier_status: string | null;
  courier_error: string | null;
  accounts?: { name: string } | null;
  order_items: { name: string; qty: number; notes: string | null }[];
  delivery_notes: string | null;
};
type Driver = { id: string; full_name: string | null; email: string | null };

/**
 * Choose how an unpaid order was settled. The select always sits on its prompt,
 * so the same method can be picked again straight after.
 */
function MarkPaidSelect({
  order,
  onPick,
}: {
  order: OrderRow;
  onPick: (method: MarkPaidMethod) => void;
}) {
  return (
    <select
      value=""
      aria-label={`Mark order #${order.order_number} paid`}
      onChange={(e) => {
        const method = e.target.value as MarkPaidMethod;
        if (method) onPick(method);
      }}
      className="rounded-full border border-border bg-card px-2 py-1 text-xs font-semibold hover:border-primary"
    >
      <option value="" disabled>
        Mark paid…
      </option>
      {MARK_PAID_METHODS.map((method) => (
        <option key={method} value={method}>
          {MARK_PAID_LABELS[method]}
        </option>
      ))}
    </select>
  );
}

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Admin — Cafe1" },
      { name: "description", content: "Cafe1 admin dashboard." },
      { property: "og:title", content: "Orders & Outstanding Payments — Cafe1" },
      { property: "og:description", content: "Manage Cafe1 orders and outstanding payments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  return (
    <RequireRole roles={["admin"]} next="/admin">
      <Admin />
    </RequireRole>
  );
}

function Admin() {
  const { user, loading } = useSession();
  const { has, loading: rolesLoading } = useRoles(user);
  const canLoadOrders = has("admin");
  const canLoadDrivers = canLoadOrders || has("staff");
  const navigate = useNavigate();
  const [orderQuery,setOrderQuery] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [feed, setFeed] = useState<"all" | "outstanding">("all");
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const update = useServerFn(updateOrderStatus);
  const markPaid = useServerFn(markPaidManually);
  const assign = useServerFn(assignDriver);
  const fetchDrivers = useServerFn(listDrivers);
  const refund = useServerFn(refundOrder);
  const cancelTab = useServerFn(cancelTabOrder);
  const settleTab = useServerFn(settleTabOrder);

  async function doCancelTab(o: OrderRow) {
    const reason = await askPrompt({
      title: `Cancel tab order #${o.order_number}?`,
      description: "The charge is removed from the house tab and the ticket is cancelled.",
      label: "Reason",
      placeholder: "e.g. ordered by mistake",
      confirmLabel: "Cancel order",
    });
    if (!reason || reason.trim().length < 3) return;
    try {
      await cancelTab({ data: { order_id: o.id, reason: reason.trim() } });
      setOrders((prev) =>
        prev.map((row) =>
          row.id === o.id
            ? { ...row, status: "cancelled", payment_status: "pending", account_id: null }
            : row,
        ),
      );
      toast.success("Tab order cancelled");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not cancel that order");
    }
  }

  /**
   * Mark an unpaid order paid: house-tab charges go through the audited settle
   * path so the charge leaves the tab, everything else is written off as paid.
   */
  async function doMarkPaid(o: OrderRow, method: MarkPaidMethod) {
    const previous = orders;
    setOrders((prev) =>
      prev.map((row) => (row.id === o.id ? { ...row, payment_status: "paid" } : row)),
    );
    try {
      if (markPaidRoute(o) === "tab") {
        await settleTab({ data: { order_id: o.id, method } });
      } else {
        await markPaid({ data: { order_id: o.id, method } });
      }
      toast.success(`#${o.order_number} marked paid · ${MARK_PAID_LABELS[method]}`);
    } catch (e) {
      setOrders(previous);
      toast.error(e instanceof Error ? e.message : "Could not mark that order paid");
    }
  }

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/admin/login", search: { next: "/admin" } });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!user || !canLoadOrders) return;
    let active = true;
    async function load() {
      const selection = "id, order_number, status, payment_status, type, total_cents, customer_name, customer_phone, created_at, scheduled_for, schedule_mode, driver_id, account_id, courier_provider, courier_external_id, courier_status, courier_error, accounts(name), delivery_notes, order_items(name, qty, notes)";
      try {
      const { data, error } = await supabase
        .from("orders")
        .select(selection)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      const merged = new Map((data ?? []).map((order) => [order.id, order as OrderRow]));
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data: unpaid, error: unpaidError } = await supabase.from("orders")
          .select(selection)
          .in("payment_status", [...OUTSTANDING_PAYMENT_STATUSES])
          .neq("status", "cancelled")
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, offset + pageSize - 1);
        if (unpaidError) throw unpaidError;
        for (const order of unpaid ?? []) merged.set(order.id, order as OrderRow);
        if ((unpaid?.length ?? 0) < pageSize) break;
      }
      if (active) {
        setOrders([...merged.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)));
        setOrdersError(null);
      }
      } catch {
        if (active) setOrdersError("Could not load all outstanding orders. Please refresh and try again.");
      } finally {
        if (active) setOrdersLoading(false);
      }
    }
    load();
    const ch = supabase
      .channel("admin-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => load())
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(ch);
    };
  }, [user, canLoadOrders]);

  useEffect(() => {
    if (!user || !canLoadDrivers) return;
    fetchDrivers()
      .then((d) => setDrivers(d as Driver[]))
      .catch(() => {});
  }, [user, canLoadDrivers, fetchDrivers]);

  async function setStatus(o: OrderRow, next: string, label?: string) {
    try {
      await update({ data: { order_id: o.id, status: next as "preparing" } });
      toast.success(label ?? `Marked ${next.replace(/_/g, " ")}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    }
  }

  async function doAssign(orderId: string, driverId: string) {
    if (!driverId) return;
    try {
      await assign({ data: { order_id: orderId, driver_id: driverId } });
      toast.success("Driver assigned · out for delivery");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function doRefund(o: OrderRow) {
    const raw = await askPrompt({
      title: `Refund order #${o.order_number}`,
      description: `Leave blank to refund the full ${money(o.total_cents)}, or enter a partial amount in £.`,
      label: "Refund amount (£)",
      placeholder: money(o.total_cents).replace("£", ""),
      inputMode: "decimal",
      confirmLabel: "Refund",
    });
    if (raw === null) return;
    const trimmed = raw.trim();
    let amount_cents: number | undefined;
    if (trimmed) {
      const parsed = Math.round(Number(trimmed) * 100);
      if (!Number.isFinite(parsed) || parsed <= 0) return toast.error("Enter a valid amount");
      amount_cents = parsed;
    }
    try {
      const res = await refund({
        data: { order_id: o.id, ...(amount_cents ? { amount_cents } : {}) },
      });
      toast.success(`Refunded ${money(res.amount_cents)} · ${res.note}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Refund failed");
    }
  }

  const incoming = orders.filter((o) => o.status === "paid");
  const outstanding = orders.filter(isOutstandingOrder);
  const visibleOrders = (feed === "outstanding" ? outstanding : orders).filter(o=>
    orderMatches(o.order_number,orderQuery,[o.customer_name,o.accounts?.name,o.type,o.status,
      ...(o.order_items??[]).map(i=>i.name)]));
  const courierExceptions = orders.filter(
    (order) =>
      order.courier_provider === "uber_direct" &&
      (order.courier_status === "booking_review" ||
        ["canceled", "cancelled", "returned"].includes(order.courier_status ?? "") ||
        Boolean(order.courier_error)),
  );
  useAlertOnIncrease(
    incoming.length,
    "New order · Cafe1",
    `${incoming.length} order${incoming.length === 1 ? "" : "s"} awaiting acceptance`,
  );
  const { perm, request } = useNotificationPermission();

  if (!rolesLoading && user && !has("admin") && !has("staff")) {
    return (
      <div className="p-10 text-center text-muted-foreground">
        Not authorised. Ask an admin to grant you a role.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <AdminNav />
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-bold">Orders</h1>
          <div className="flex flex-wrap gap-2 text-sm">
            <button
              onClick={request}
              className="flex items-center gap-1 rounded-full border border-border bg-card px-3 py-2 font-semibold hover:border-primary"
              title={perm === "granted" ? "Alerts on" : "Enable alerts"}
            >
              {perm === "granted" ? (
                <Bell className="h-4 w-4 text-primary" />
              ) : (
                <BellOff className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {perm === "granted"
                  ? "Alerts on"
                  : perm === "unsupported"
                    ? "No alerts"
                    : "Enable alerts"}
              </span>
            </button>
            <Link
              to="/kds"
              className="rounded-full border border-border bg-card px-4 py-2 font-semibold hover:border-primary"
            >
              KDS
            </Link>
            <Link
              to="/driver"
              className="rounded-full border border-border bg-card px-4 py-2 font-semibold hover:border-primary"
            >
              Driver
            </Link>
            <Link
              to="/admin/menu"
              className="rounded-full border border-border bg-card px-4 py-2 font-semibold hover:border-primary"
            >
              Menu
            </Link>
          </div>
        </div>

        {incoming.length > 0 && (
          <section className="mt-6 rounded-2xl border-2 border-primary bg-primary-soft/40 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-primary">
                🔔 New orders awaiting acceptance ({incoming.length})
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {incoming.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-col rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-display text-xl font-bold">#{o.order_number}</p>
                    <span className="text-xs font-semibold uppercase text-muted-foreground">
                      {o.type === "collection" ? "Pickup" : o.type.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-1 text-sm">
                    {o.customer_name} · {money(o.total_cents)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {o.schedule_mode === "scheduled" && o.scheduled_for
                      ? `For ${new Date(o.scheduled_for).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                      : "ASAP"}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => setStatus(o, "preparing", "Accepted · sent to kitchen")}
                      className="flex flex-1 items-center justify-center gap-1 rounded-full bg-primary py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
                    >
                      <Check className="h-4 w-4" /> Accept
                    </button>
                    <a
                      href={`/print/${o.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="grid h-9 w-9 place-items-center rounded-full border border-border hover:border-primary hover:text-primary"
                      aria-label="Print"
                    >
                      <Printer className="h-4 w-4" />
                    </a>
                    <button
                      onClick={() => setStatus(o, "cancelled", "Cancelled")}
                      className="rounded-full border border-border px-3 text-xs font-semibold hover:border-primary hover:text-primary"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {courierExceptions.length > 0 && (
          <section
            role="alert"
            aria-label="Uber Direct courier exceptions"
            className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="min-w-0">
                <h2 className="font-semibold text-foreground">
                  Uber Direct: {courierExceptions.length} booking or delivery exception
                  {courierExceptions.length === 1 ? "" : "s"} in recent orders
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Check the Uber Direct portal and reconcile any uncertain booking before
                  attempting to send another courier. An interrupted request may already have
                  created a chargeable delivery.
                </p>
                <p className="mt-2 text-sm font-medium">
                  Orders: {courierExceptions.slice(0, 8).map((order) => `#${order.order_number}`).join(", ")}
                  {courierExceptions.length > 8 ? " and more" : ""}
                </p>
              </div>
            </div>
          </section>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {(
            [
              ["all", `Recent + outstanding (${orders.length})`],
              [
                "outstanding",
                `Outstanding unpaid (${outstanding.length})`,
              ],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              onClick={() => {setFeed(key);setOrderQuery("")}}
              variant={feed === key ? "default" : "outline"}
              aria-pressed={feed === key}
            >
              {label}
            </Button>
          ))}
          <Link
            to="/admin/accounts"
            className="ml-auto rounded-full border border-border px-4 py-1.5 text-xs font-semibold hover:border-primary hover:text-primary"
          >
            House accounts →
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input type="search" placeholder="Order #, customer, account or dish" aria-label="Search displayed orders"
            value={orderQuery} onChange={e=>setOrderQuery(e.target.value)}
            className="h-11 min-w-0 flex-1 rounded-xl border bg-card px-3 text-base sm:max-w-sm"/>
          {orderQuery && <Button variant="outline" onClick={()=>setOrderQuery("")}>Clear ({visibleOrders.length} found)</Button>}
        </div>
        {ordersError && <p role="alert" className="mt-3 text-sm text-destructive">{ordersError}</p>}
        <div className="mt-3 overflow-x-auto rounded-lg border border-border bg-card" tabIndex={0} aria-label="Orders table">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-primary-soft text-left text-xs uppercase tracking-wider text-primary">
              <tr>
                <th className="p-3">#</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Items</th>
                <th className="p-3">Type</th>
                <th className="p-3">Payment</th>
                <th className="p-3">Status</th>
                <th className="p-3">Total</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibleOrders.map((o) => (
                <tr key={o.id}>
                  <td className="p-3 font-semibold">
                    #{o.order_number}
                    <span className="mt-1 block whitespace-nowrap text-xs font-normal text-muted-foreground">
                      {new Date(o.created_at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </td>
                  <td className="p-3">
                    {o.customer_name}
                    <br />
                    <span className="text-xs text-muted-foreground">{o.customer_phone}</span>
                  </td>
                  <td className="min-w-48 p-3">
                    {o.order_items.map((item, index) => <div key={index} className="mb-1">
                      {item.qty} × {item.name}
                      {item.notes && <p className="text-xs text-muted-foreground">{item.notes}</p>}
                    </div>)}
                    {o.delivery_notes && <p className="text-xs text-muted-foreground">{o.delivery_notes}</p>}
                  </td>
                  <td className="p-3 capitalize">
                    {o.type === "collection" ? "Pickup" : o.type.replace("_", " ")}
                    <br />
                    <span className="text-xs text-muted-foreground">
                      {o.schedule_mode === "scheduled" && o.scheduled_for
                        ? new Date(o.scheduled_for).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "ASAP"}
                    </span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        o.payment_status === "paid"
                          ? "bg-primary-soft text-primary"
                          : o.payment_status === "on_account"
                            ? "bg-destructive/10 text-destructive"
                            : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {o.payment_status === "on_account" ? "Unpaid · tab" : o.payment_status}
                    </span>
                    {o.payment_status === "on_account" && (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {o.accounts?.name ?? "House account"}
                      </span>
                    )}
                  </td>
                  <td className="p-3 capitalize">
                    {o.status.replace(/_/g, " ")}
                    {o.courier_provider === "uber_direct" && (
                      <span className="mt-1 block text-xs normal-case text-muted-foreground">
                        Uber Direct: {o.courier_status?.replace(/_/g, " ") ?? "not yet dispatched"}
                      </span>
                    )}
                    {o.courier_status === "booking_review" && (
                      <span className="mt-1 block text-xs font-semibold normal-case text-amber-700">
                        Manager reconciliation required
                      </span>
                    )}
                  </td>
                  <td className="p-3 font-semibold">{money(o.total_cents)}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      {markPaidRoute(o) && (
                        <MarkPaidSelect order={o} onPick={(method) => void doMarkPaid(o, method)} />
                      )}
                      {o.status === "paid" && (
                        <button
                          onClick={() => setStatus(o, "preparing", "Accepted")}
                          className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                        >
                          Accept
                        </button>
                      )}
                      {o.status === "preparing" && (
                        <button
                          onClick={() => setStatus(o, "ready")}
                          className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                        >
                          → ready
                        </button>
                      )}
                      {o.status === "ready" && o.type === "delivery" && (
                        <select
                          defaultValue=""
                          onChange={(e) => doAssign(o.id, e.target.value)}
                          className="rounded-full border border-border bg-card px-2 py-1 text-xs font-semibold hover:border-primary"
                        >
                          <option value="" disabled>
                            Assign driver…
                          </option>
                          {drivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.full_name || d.email || d.id.slice(0, 6)}
                            </option>
                          ))}
                          {!drivers.length && <option disabled>No drivers</option>}
                        </select>
                      )}
                      {o.status === "ready" &&
                        (o.type === "collection" || o.type === "dine_in") && (
                          <button
                            onClick={() =>
                              setStatus(
                                o,
                                "completed",
                                o.type === "dine_in" ? "Served" : "Collected",
                              )
                            }
                            className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                          >
                            {o.type === "dine_in" ? "Served" : "Collected"}
                          </button>
                        )}
                      {o.status === "out_for_delivery" && (
                        <span className="text-xs text-muted-foreground">Driver en route</span>
                      )}
                      {(o.payment_status === "paid" || o.payment_status === "on_account") && (
                        <button
                          onClick={() => doRefund(o)}
                          className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted-foreground hover:border-primary hover:text-primary"
                        >
                          Refund
                        </button>
                      )}
                      {o.payment_status === "on_account" && o.status !== "cancelled" && (
                        <button
                          onClick={() => void doCancelTab(o)}
                          className="rounded-full border border-destructive px-3 py-1 text-xs font-semibold text-destructive hover:bg-destructive hover:text-destructive-foreground"
                        >
                          Cancel tab order
                        </button>
                      )}
                      <a
                        href={`/print/${o.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="grid h-7 w-7 place-items-center rounded-full border border-border hover:border-primary hover:text-primary"
                        aria-label="Print"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
              {!visibleOrders.length && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-muted-foreground">
                    {ordersLoading ? "Loading orders…" : ordersError ? "Orders unavailable." : orderQuery ? "No matching orders in this view." : feed === "outstanding" ? "No outstanding unpaid orders." : "No orders yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
