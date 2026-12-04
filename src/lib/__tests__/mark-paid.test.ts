import { describe, expect, it } from "vitest";
import {
  MARK_PAID_METHODS,
  markPaidRoute,
  statusAfterMarkPaid,
} from "../mark-paid";

describe("marking unpaid orders paid from the orders list", () => {
  it("routes a completed house-tab ticket to the tab settle path", () => {
    expect(markPaidRoute({ status: "completed", payment_status: "on_account" })).toBe("tab");
  });

  it("routes an unpaid card ticket to the manual path", () => {
    expect(markPaidRoute({ status: "delivered", payment_status: "pending" })).toBe("manual");
  });

  it("offers nothing for paid, refunded, failed or cancelled orders", () => {
    expect(markPaidRoute({ status: "completed", payment_status: "paid" })).toBeNull();
    expect(markPaidRoute({ status: "completed", payment_status: "refunded" })).toBeNull();
    expect(markPaidRoute({ status: "completed", payment_status: "failed" })).toBeNull();
    expect(markPaidRoute({ status: "cancelled", payment_status: "pending" })).toBeNull();
    expect(markPaidRoute({ status: "cancelled", payment_status: "on_account" })).toBeNull();
  });

  it("keeps a finished ticket finished when it is marked paid", () => {
    expect(statusAfterMarkPaid("completed")).toBe("completed");
    expect(statusAfterMarkPaid("delivered")).toBe("delivered");
    expect(statusAfterMarkPaid("preparing")).toBe("preparing");
    expect(statusAfterMarkPaid("paid")).toBe("paid");
  });

  it("moves a not-yet-paid ticket into the kitchen queue", () => {
    expect(statusAfterMarkPaid("pending_payment")).toBe("paid");
  });

  it("offers the same four methods the tab settle function accepts", () => {
    expect([...MARK_PAID_METHODS]).toEqual(["cash", "card", "bank_transfer", "other"]);
  });
});
