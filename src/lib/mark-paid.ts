/**
 * Rules for marking an unpaid order as paid from the Orders list.
 *
 * Two very different kinds of unpaid order live in the same feed:
 *  - house-tab charges (payment_status "on_account"), which must be settled
 *    through the audited database function so the charge leaves the tab balance
 *    and a payment record is kept;
 *  - ordinary unpaid tickets (payment_status "pending"), e.g. a card payment
 *    that never registered, which are simply written off as paid.
 */

/**
 * The methods offered in the Orders list. Kept to the two that every path
 * accepts: the tab settle function allows cash, card, bank_transfer and other,
 * while the orders table only stores cash, card, split, voucher or account —
 * so cash and card are the only ones that work on both kinds of order.
 */
export const MARK_PAID_METHODS = ["cash", "card"] as const;

export type MarkPaidMethod = (typeof MARK_PAID_METHODS)[number];

export const MARK_PAID_LABELS: Record<MarkPaidMethod, string> = {
  cash: "Cash",
  card: "Card",
};

type MarkPaidOrder = { status: string; payment_status: string; total_cents: number };

/**
 * How this order should be marked paid, or null when there is nothing to mark.
 * "tab" → house-tab settle, "manual" → write the ticket off as paid.
 *
 * A house-tab charge with an amount must go through the settle function so the
 * payment is recorded and the charge leaves the tab. A £0 tab charge cannot:
 * the payment record it would write has to be above zero, so those are written
 * off directly instead.
 */
export function markPaidRoute(order: MarkPaidOrder): "tab" | "manual" | null {
  if (order.status === "cancelled") return null;
  if (order.payment_status === "on_account") {
    return order.total_cents > 0 ? "tab" : "manual";
  }
  if (order.payment_status === "pending") return "manual";
  return null;
}

/**
 * Marking an order paid must never send a finished ticket back to the
 * "awaiting acceptance" pile, so only a not-yet-paid ticket moves on.
 * Generic so the caller's own status type is preserved.
 */
export function statusAfterMarkPaid<T extends string>(status: T): T {
  return status === "pending_payment" ? ("paid" as T) : status;
}
