import { describe, it, expect } from "vitest";
import {
  buildScheduleSlots,
  computeStoreStatus,
  type BusinessSettings,
} from "./business";
import { serviceWindow, consumption } from "./st-albans";
import {
  claimBreakdown,
  dailyClaimTotals,
  cafeClaimsFromCsv,
  externalClaimsFromCsv,
  duplicateClaimsAgainstCourt,
} from "./juror-claims";
import { hubriseSummary } from "./channel-inbox.server";
const hours = Array.from({ length: 7 }, (_, day_of_week) => ({
  day_of_week,
  open_time: "09:00",
  close_time: "16:00",
  closed: false,
}));
describe("St Albans service", () => {
  it.each([
    "2027-01-01",
    "2027-01-02",
    "2027-03-26",
    "2027-03-29",
    "2028-04-17",
    "2029-04-02",
  ])("excludes %s", (date) => {
    const now = new Date(date + "T10:00Z");
    expect(serviceWindow(now)).toBe(false);
    expect(buildScheduleSlots({ hours, now, daysAhead: 1 })).toEqual([]);
  });
  it("uses London summer time on other devices, including the Easter transition", () => {
    const slots = buildScheduleSlots({
      hours,
      now: new Date("2027-03-25T17:00Z"),
    });
    expect(slots[0].value).toBe("2027-03-30T08:00:00.000Z");
    expect(slots.every((s) => serviceWindow(new Date(s.value)))).toBe(true);
    expect(
      computeStoreStatus(hours, null, new Date("2027-03-30T14:59Z")).open,
    ).toBe(true);
    expect(
      computeStoreStatus(hours, null, new Date("2027-03-30T15:00Z")).open,
    ).toBe(false);
  });
  it("respects emergency pauses and exceptional closures", () => {
    const now = new Date("2027-06-03T10:00Z");
    const settings = { accepting_orders: false } as BusinessSettings;
    expect(buildScheduleSlots({ hours, now, settings })).toEqual([]);
    expect(
      computeStoreStatus(hours, null, now, [
        { holiday_date: "2027-06-03", name: "Local" },
      ]).open,
    ).toBe(false);
  });
  it("separates repeat purchases from possible duplicate payments", () => {
    const rows = dailyClaimTotals(
      [200, 371, 400, 100].map((amount_cents, i) => ({
        amount_cents,
        for_date: i === 3 ? "2027-01-05" : "2027-01-04",
        voucher_code: i === 2 ? "J02" : "J01",
        order_number: i + 1,
        redeemed_at: "2027-01-04T11:00Z",
      })),
    );
    expect(claimBreakdown(rows)).toEqual({
      dates: [
        ["2027-01-04", 971],
        ["2027-01-05", 100],
      ],
      jurors: [
        ["J01", 671],
        ["J02", 400],
      ],
    });
    const csv = [
      "Date,Juror ID,Transactions,Amount claimed GBP",
      ...rows.map((x) =>
        [x.date, x.juror_id, x.transactions, x.total_cents / 100].join(","),
      ),
      ",TOTAL,4,10.71",
    ].join("\n");
    expect(
      duplicateClaimsAgainstCourt(
        cafeClaimsFromCsv(csv),
        externalClaimsFromCsv(
          "Juror ID,Date,Status,Amount\nJ01,04/01/2027,Paid,5.71\nJ02,04/01/2027,Pending,4",
        ),
      ),
    ).toHaveLength(1);
  });
  it("counts drink packaging once per cup", () => {
    expect(
      Object.fromEntries(
        consumption([{ qty: 2, cup: true, recipe: { milk: 120 } }]),
      ),
    ).toEqual({ "cutlery-set": 1, cup: 2, lid: 2, milk: 240 });
  });
  it.each([
    "Just Eat Flyt Bridge",
    "Just Eat Takeaway Bridge",
    "Uber Eats Bridge",
    "Deliveroo Bridge",
  ])("routes accepted %s orders for kitchen review", async (channel) => {
    const order = {
      id: "abc",
      location_id: "c1",
      created_by: channel,
      status: "accepted",
      total: "5.20 GBP",
      service_type: "delivery",
      asap: true,
      items: [{ product_name: "Lunch", sku_ref: "food", quantity: "1" }],
    };
    const response = await hubriseSummary("c1", "abc", "fixture", async () =>
      Response.json(order),
    );
    expect(response.kitchen.state).toBe("review");
  });
});
