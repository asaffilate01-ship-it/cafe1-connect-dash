/** Scheduled time is the delivery target. Delivery lead includes preparation. */
export function pickupTime(
  mode: string | null,
  slot: string | null,
  prep: number,
  delivery: number,
  now = Date.now(),
) {
  const ready = now + Math.max(0, prep) * 60000;
  if (mode === "asap" && !slot) return new Date(ready);
  if (mode !== "scheduled" || !slot) return null;
  const due = Date.parse(slot);
  if (!Number.isFinite(due) || due < ready) return null;
  return new Date(Math.max(ready, due - Math.max(0, delivery - prep) * 60000));
}
export function publicCourier(source: string, internal: boolean) {
  return !internal && ["web", "website", "mealdeck"].includes(source);
}
