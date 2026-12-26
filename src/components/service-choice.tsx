import { useRef, useState } from "react";
import { useDeliveryCheck } from "@/hooks/use-delivery-check";
import { ArrowRight, Bike, Check, ExternalLink, Store, Utensils } from "lucide-react";
import type { DeliveryResult } from "@/lib/delivery.functions";
import { ukPostcode } from "@/lib/partner-coverage";
import type { OrderContext, OrderMode } from "@/lib/order-context";
import { useStoreStatus } from "@/hooks/use-store-status";
import { money } from "@/lib/format";

export type Method = Pick<OrderContext, "mode" | "postcode" | "distance_m">;
export function Alternatives({
  area,
  choose,
}: {
  area: DeliveryResult;
  choose: (mode: "dine_in" | "collection") => void;
}) {
  return (
    <div className="mt-3 space-y-3">
      <p role="alert" className="text-sm font-semibold text-destructive">
        {area.message}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => choose("collection")}
          className="min-h-12 rounded-xl bg-primary px-2 font-bold text-primary-foreground"
        >
          Collect instead
        </button>
        <button
          type="button"
          onClick={() => choose("dine_in")}
          className="min-h-12 rounded-xl border border-primary px-2 font-bold text-primary"
        >
          Dine in instead
        </button>
      </div>
      {!!area.partners?.length && (
        <section className="border-t pt-3" aria-label="Other delivery options">
          <h3 className="font-bold">Check delivery partners</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter your address on the partner’s site and look for Café 1 St Albans. Availability,
            prices and fees may differ. Your basket stays here.
          </p>
          {area.partners.map((p) => (
            <a
              key={p.label}
              href={p.href}
              target="_blank"
              rel="noreferrer noopener"
              className="flex min-h-12 items-center justify-between gap-2 border-b py-2 text-sm font-semibold hover:underline"
            >
              <span>{p.label}</span>
              <span className="inline-flex items-center gap-1 text-primary">
                {p.checked
                  ? "Postcode covered · confirm address"
                  : p.listing
                    ? "Check address"
                    : "Search on partner"}{" "}
                <ExternalLink size={14} aria-hidden />
              </span>
            </a>
          ))}
        </section>
      )}
    </div>
  );
}

const methods = [
  { id: "dine_in", label: "Dine in", Icon: Utensils },
  { id: "collection", label: "Collection", Icon: Store },
  { id: "delivery", label: "Delivery", Icon: Bike },
] as const;

export function ServiceChoice({
  current,
  disabled = false,
  choose,
}: {
  current?: Method | null;
  disabled?: boolean;
  choose: (value: Method) => void;
}) {
  const [mode, setMode] = useState<OrderMode | undefined>(current?.mode);
  const [postcode, setPostcode] = useState(current?.postcode ?? "");
  const { area, areaBusy, setArea, verifyPostcode } = useDeliveryCheck();
  const { settings } = useStoreStatus();
  const input = useRef<HTMLInputElement>(null);
  function select(id: OrderMode) {
    setMode(id);
    setArea(null);
    if (id !== "delivery") choose({ mode: id });
    else requestAnimationFrame(() => input.current?.focus());
  }
  return (
    <div>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Order method">
        {methods.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            disabled={disabled}
            aria-pressed={mode === id}
            onClick={() => select(id)}
            className="flex min-h-24 disabled:opacity-60 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card text-[13px] font-bold shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white sm:min-h-28 sm:text-base"
          >
            <Icon aria-hidden size={25} strokeWidth={1.7} />
            {label}
          </button>
        ))}
      </div>
      {mode === "delivery" && (
        <div className="mt-4">
          <label htmlFor="service-postcode" className="text-sm font-bold">
            Delivery postcode
          </label>
          <div className="mt-1 flex gap-2">
            <input
              ref={input}
              id="service-postcode"
              autoComplete="postal-code"
              maxLength={16}
              value={postcode}
              placeholder="AL1 3JU"
              onChange={(e) => {
                setPostcode(e.target.value);
                setArea(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (!areaBusy) void verifyPostcode(postcode);
                }
              }}
              className="min-h-12 min-w-0 flex-1 rounded-xl border bg-background px-3 uppercase"
            />
            <button
              type="button"
              className="min-h-12 rounded-xl bg-foreground px-4 font-bold text-background disabled:opacity-60"
              disabled={areaBusy || !postcode.trim()}
              onClick={() => void verifyPostcode(postcode)}
            >
              {areaBusy ? "Checking…" : "Check"}
            </button>
          </div>
          {area?.ok && area.postcode === ukPostcode(postcode) ? (
            <>
              <p role="status" className="mt-3 flex items-center gap-2 text-sm font-semibold">
                <Check size={18} />
                {area.message}
              </p>
              {settings && (
                <p className="mt-1 text-sm">
                  Delivery {money(settings.delivery_fee_cents)}
                  {settings.free_delivery_threshold_cents
                    ? " · Free from " + money(settings.free_delivery_threshold_cents)
                    : ""}
                  {settings.min_order_cents > 0
                    ? " · Minimum " + money(settings.min_order_cents)
                    : ""}
                </p>
              )}
              <button
                type="button"
                className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-bold text-primary-foreground"
                onClick={() =>
                  choose({ mode: "delivery", postcode: area.postcode, distance_m: area.distance_m })
                }
              >
                Continue with delivery <ArrowRight size={17} />
              </button>
            </>
          ) : area && !area.ok ? (
            <Alternatives area={area} choose={select} />
          ) : (
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              We’ll check whether we deliver to your area.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
