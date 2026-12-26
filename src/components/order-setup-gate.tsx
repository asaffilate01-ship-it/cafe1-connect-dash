import { useEffect, useMemo, useState } from "react";
import { ServiceChoice, type Method } from "./service-choice";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import {
  orderContext,
  type OrderContext,
  type ScheduleMode,
  useOrderContext,
} from "@/lib/order-context";
import { useStoreStatus } from "@/hooks/use-store-status";
import { buildScheduleSlots } from "@/lib/business";
import { MapPin, Clock } from "lucide-react";
import { JUROR_APPROVED_ROOMS } from "@/lib/juror";

/**
 * Jury Only menu: delivery is restricted to the court jury areas — nowhere else.
 */
export const JURY_DELIVERY_ROOMS = JUROR_APPROVED_ROOMS.map((room) => ({
  id: room.id,
  label: room.label,
  postcode: room.venue.postcode,
}));

export function OrderSetupGate({
  open,
  onClose,
  dismissible = true,
  juryOnly = false,
  startDelivery = false,
}: {
  open: boolean;
  onClose: () => void;
  dismissible?: boolean;
  /** Restrict delivery to the court jury areas (Jury Only menu). */
  juryOnly?: boolean;
  startDelivery?: boolean;
}) {
  const existing = useOrderContext();
  const { status, settings, hours, holidays } = useStoreStatus();
  const [step, setStep] = useState<1 | 2>(1);
  const [method, pick] = useState<Method>(existing ?? { mode: "collection" });
  const mode = juryOnly ? "delivery" : method.mode;
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(existing?.schedule_mode ?? "asap");
  const [scheduledFor, setScheduledFor] = useState<string>(existing?.scheduled_for ?? "");
  const [juryRoom, setJuryRoom] = useState<string>(existing?.jury_room ?? "");
  const timeSlots = useMemo(
    () => buildScheduleSlots({ hours, holidays, settings, mode }),
    [hours, holidays, settings, mode],
  );

  // Drop a previously chosen slot if it's no longer valid for this mode/day.
  useEffect(() => {
    if (scheduledFor && !timeSlots.some((s) => s.value === scheduledFor)) setScheduledFor("");
  }, [timeSlots, scheduledFor]);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    pick(existing?.jury_room ? { mode: "collection" } : (existing ?? { mode: "collection" }));
    setJuryRoom(existing?.jury_room ?? "");
    setScheduleMode(existing?.schedule_mode ?? "asap");
    setScheduledFor(existing?.scheduled_for ?? "");
  }, [open, existing]);
  const room = JURY_DELIVERY_ROOMS.find((r) => r.label === juryRoom);
  function finish() {
    if (juryOnly && !room) return;
    if (!juryOnly && mode === "delivery" && (!method.postcode || method.distance_m == null)) return;
    const next: OrderContext = {
      ...(juryOnly
        ? { mode: "delivery" as const, postcode: room?.postcode, jury_room: room?.label }
        : method),
      schedule_mode: scheduleMode,
      scheduled_for: scheduleMode === "scheduled" ? scheduledFor : undefined,
    };
    orderContext.set(next);
    onClose();
  }

  const canPreorder = !!settings?.allow_preorder_when_closed;
  const forceScheduled = !status.open && canPreorder;

  useEffect(() => {
    if (forceScheduled && scheduleMode === "asap") setScheduleMode("scheduled");
  }, [forceScheduled, scheduleMode, open]);

  if (!open) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && dismissible) onClose();
      }}
    >
      <DialogContent
        className={
          "max-h-[94dvh] w-[95vw] max-w-lg overflow-y-auto rounded-3xl p-5 " +
          (dismissible ? "" : "[&>button]:hidden")
        }
        onEscapeKeyDown={(e) => {
          if (!dismissible) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (!dismissible) e.preventDefault();
        }}
      >
        <DialogTitle className="pr-7 font-display text-2xl">
          {step === 2
            ? "When would you like it?"
            : juryOnly
              ? "Choose a delivery point"
              : "How would you like your order?"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Choose a service and time for your order.
        </DialogDescription>
        <div className="space-y-4">
          {step === 1 && (
            <>
              {!juryOnly && (
                <ServiceChoice
                  current={
                    startDelivery
                      ? { mode: "delivery", postcode: existing?.postcode }
                      : method.mode === "delivery"
                        ? method
                        : existing
                  }
                  choose={(value) => {
                    pick(value);
                    setStep(2);
                  }}
                />
              )}
              {juryOnly && (
                <div className="rounded-2xl border border-border bg-background p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <MapPin className="h-4 w-4 text-primary" /> Where in the court?
                  </p>
                  <div className="mt-3 space-y-2">
                    {JURY_DELIVERY_ROOMS.map((r) => (
                      <button
                        type="button"
                        key={r.id}
                        onClick={() => setJuryRoom(r.label)}
                        className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${
                          juryRoom === r.label
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card hover:border-primary"
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Jury Only orders are delivered to these jury areas only — we can't deliver
                    anywhere else.
                  </p>
                </div>
              )}

              {juryOnly && (
                <button
                  type="button"
                  disabled={!room}
                  onClick={() => setStep(2)}
                  className="min-h-12 w-full rounded-xl bg-primary font-bold text-primary-foreground disabled:opacity-60"
                >
                  Continue
                </button>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {(["asap", "scheduled"] as const).map((s) => {
                  const disabled = s === "asap" && forceScheduled;
                  return (
                    <button
                      type="button"
                      key={s}
                      disabled={disabled}
                      onClick={() => setScheduleMode(s)}
                      className={`flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border text-sm font-semibold transition ${
                        scheduleMode === s
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background hover:border-primary"
                      } disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      <Clock className="h-4 w-4" />
                      {s === "asap" ? "ASAP" : "Schedule for later"}
                    </button>
                  );
                })}
              </div>

              {scheduleMode === "scheduled" && (
                <select
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="h-12 w-full rounded-xl border border-border bg-background px-4"
                >
                  <option value="">Select a time slot…</option>
                  {timeSlots.length === 0 && <option disabled>No slots available</option>}
                  {timeSlots.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              )}

              {forceScheduled && (
                <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-900">
                  We're closed right now — pre-order for a later time.
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="h-12 flex-1 rounded-full border border-border font-semibold hover:bg-muted"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={finish}
                  disabled={scheduleMode === "scheduled" && !scheduledFor}
                  className="h-12 flex-[2] rounded-full bg-primary font-semibold text-primary-foreground shadow-brand transition hover:bg-primary-hover disabled:opacity-60"
                >
                  Start ordering
                </button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
