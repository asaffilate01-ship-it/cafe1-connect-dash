import { describe, it, expect } from "vitest";
import {
  serviceWindow,
  commissionPence,
  consumption,
  attendanceReview,
} from "./st-albans";
import { allChecked, lineKey } from "./line-checks";
import { courierDispatchGate } from "./courier-dispatch-policy";
describe("St Albans", () => {
  it("checks UK opening dates, holidays, BST and close", () => {
    for (const t of [
      "2027-01-04T08:59Z",
      "2027-01-04T16:00Z",
      "2027-03-26T10:00Z",
      "2027-03-29T11:00Z",
      "2027-01-10T11:00Z",
      "2027-06-10T15:00Z",
    ])
      expect(serviceWindow(new Date(t))).toBe(false);
    for (const t of ["2027-01-04T09:00Z", "2027-06-10T08:00Z"])
      expect(serviceWindow(new Date(t))).toBe(true);
  });
  it("checks every line and invalidates edits", () => {
    const item = {
      id: "A",
      name: "Soup",
      qty: 2,
      notes: null,
      menu_item_id: null,
    };
    const lines = [item, { ...item, id: "B" }],
      keys = lines.map(lineKey);
    expect(allChecked(lines, keys)).toBe(true);
    expect(allChecked(lines, keys.slice(1))).toBe(false);
    expect(allChecked(lines, [keys[0], keys[0]])).toBe(false);
    expect(allChecked([], [])).toBe(false);
    expect(allChecked([{ ...item, qty: 1 }, lines[1]], keys)).toBe(false);
  });
  it("excludes private handovers and marketplaces", () => {
    const order = {
      type: "delivery",
      source: "website",
      status: "paid",
      payment_status: "paid",
      courier_provider: null,
      courier_status: null,
      courier_external_id: null,
    };
    for (const field of [
      { jury_room: "Lounge" },
      { voucher_cents: 1 },
      { pos_terminal: "judge" },
      { staff_member_id: "1" },
      { court_location: "Office" },
      { source: "Just Eat" },
      { source: "Uber Eats" },
    ])
      expect(courierDispatchGate({ ...order, ...field }).action).toBe(
        "blocked",
      );
  });
  it("settles only delivered MealDeck orders", () => {
    const s = {
      received: 2500,
      delivery: 400,
      cardFee: 60,
      status: "delivered",
      source: "mealdeck",
    };
    expect(commissionPence(s)).toBe(306);
    expect(commissionPence({ ...s, status: "ready" })).toBe(0);
    expect(commissionPence({ ...s, source: "cafe1" })).toBe(0);
  });
  it("allocates supplies by order and cup", () => {
    const stock = consumption([
      { qty: 2, cup: true, recipe: { tea: 1 } },
      { qty: 1, cup: false, recipe: { bread: 2 } },
    ]);
    expect(Object.fromEntries(stock)).toEqual({
      "cutlery-set": 1,
      tea: 2,
      bread: 2,
      cup: 2,
      lid: 2,
    });
  });
  it("requires review rather than editing pay", () => {
    expect(attendanceReview(7, 2, 10, false)).toBe("review arrival");
    expect(attendanceReview(57, 4, 3, true)).toBe("review departure");
    expect(attendanceReview(32, 1, 1, true)).toBe("outside");
    expect(attendanceReview(32, 10, 1, true)).toBe("no change");
  });
});
import { nextOrderStep, type Conversation } from "./whatsapp-order";
it("keeps IDs and payments out of chat and re-confirms changes", () => {
  const c: Conversation = {
    site: "cafe1",
    audience: "juror",
    identityVerified: false,
    extrasReviewed: true,
    amountDue: 125,
    settled: false,
    mode: "delivery",
  };
  expect(nextOrderStep(c)).toBe("secure-portal");
  expect(
    nextOrderStep({ ...c, identityVerified: true, approvedRoom: "home" }),
  ).toBe("usher-approved-handover");
  expect(nextOrderStep({ ...c, site: "mealdeck" })).toBe("open-cafe1-securely");
  const publicOrder: Conversation = {
    ...c,
    audience: "public",
    basketVersion: "v2",
    confirmedVersion: "v1",
    orderId: "1",
  };
  expect(nextOrderStep(publicOrder)).toBe("confirm-items-fees-and-total");
  expect(nextOrderStep({ ...publicOrder, confirmedVersion: "v2" })).toBe(
    "create-hosted-checkout",
  );
  expect(
    nextOrderStep({ ...publicOrder, confirmedVersion: "v2", settled: true }),
  ).toBe("track-existing-order");
});
