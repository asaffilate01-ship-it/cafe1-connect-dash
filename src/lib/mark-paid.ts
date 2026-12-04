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

/** The methods the tab settle function accepts — keep these in sync. */
export const MARK_PAID_METHODS = ["cash", "card", "bank_transfer", "other"] as const;

export type MarkPaidMethod = (typeof MARK_PAID_METHODS)[number];

export const MARK_PAID_LABELS: Record<MarkPaidMethod, string> = {
  cash: "Cash",
  card: "Card",
  bank_transfer: "Bank transfer",
  other: "Other",
};

type MarkPaidOrder = { status: string; payment_status: string };

/**
 * How this order should be marked paid, or null when there is nothing to mark.
 * "tab" → house-tab settle, "manual" → write the ticket off as paid.
 */
export function markPaidRoute(order: MarkPaidOrder): "tab" | "manual" | null {
  if (order.status === "cancelled") return null;
  if (order.payment_status === "on_account") return "tab";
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
