import { describe, expect, it } from "vitest";
import { isOutstandingOrder } from "../outstanding-orders";

describe("outstanding orders", () => {
  it("keeps completed unpaid tabs outstanding", () => {
    expect(isOutstandingOrder({ status: "completed", payment_status: "on_account" })).toBe(true);
  });
  it("keeps delivered unpaid orders outstanding", () => {
    expect(isOutstandingOrder({ status: "delivered", payment_status: "pending" })).toBe(true);
  });
  it("includes zero-price unpaid tickets without an account", () => {
    const ticket = { status: "completed", payment_status: "on_account", total_cents: 0, account_id: null };
    expect(isOutstandingOrder(ticket)).toBe(true);
  });
  it("removes settled orders", () => {
    expect(isOutstandingOrder({ status: "completed", payment_status: "paid" })).toBe(false);
  });
  it("excludes cancelled unpaid orders", () => {
    expect(isOutstandingOrder({ status: "cancelled", payment_status: "on_account" })).toBe(false);
    expect(isOutstandingOrder({ status: "cancelled", payment_status: "pending" })).toBe(false);
  });
  it("excludes failed and refunded payments", () => {
    expect(isOutstandingOrder({ status: "completed", payment_status: "failed" })).toBe(false);
    expect(isOutstandingOrder({ status: "completed", payment_status: "refunded" })).toBe(false);
  });
});