export const OUTSTANDING_PAYMENT_STATUSES = ["pending", "on_account"] as const;

export function isOutstandingOrder(order: { payment_status: string; status: string }) {
  return order.status !== "cancelled" &&
    OUTSTANDING_PAYMENT_STATUSES.some((status) => status === order.payment_status);
}