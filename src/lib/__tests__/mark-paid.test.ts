import { describe, expect, it } from "vitest";
import {
  MARK_PAID_METHODS,
  markPaidRoute,
  statusAfterMarkPaid,
} from "../mark-paid";

describe("marking unpaid orders paid from the orders list", () => {
  it("routes a priced house-tab ticket to the tab settle path", () => {
    expect(
      markPaidRoute({ status: "completed", payment_status: "on_account", total_cents: 520 }),
    ).toBe("tab");
  });

  it("writes off a zero-price house-tab ticket, which the settle path rejects", () => {
    expect(
      markPaidRoute({ status: "completed", payment_status: "on_account", total_cents: 0 }),
    ).toBe("manual");
  });

  it("routes an unpaid card ticket to the manual path", () => {
    expect(
      markPaidRoute({ status: "delivered", payment_status: "pending", total_cents: 700 }),
    ).toBe("manual");
  });

  it("offers nothing for paid, refunded, failed or cancelled orders", () => {
    expect(markPaidRoute({ status: "completed", payment_status: "paid", total_cents: 700 })).toBeNull();
    expect(markPaidRoute({ status: "completed", payment_status: "refunded", total_cents: 700 })).toBeNull();
    expect(markPaidRoute({ status: "completed", payment_status: "failed", total_cents: 700 })).toBeNull();
    expect(markPaidRoute({ status: "cancelled", payment_status: "pending", total_cents: 700 })).toBeNull();
    expect(
      markPaidRoute({ status: "cancelled", payment_status: "on_account", total_cents: 520 }),
    ).toBeNull();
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

  it("offers only the methods both the settle function and the orders table accept", () => {
    expect([...MARK_PAID_METHODS]).toEqual(["cash", "card"]);
  });
});
