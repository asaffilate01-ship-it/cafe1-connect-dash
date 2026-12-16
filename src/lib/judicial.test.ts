import { expect, it, vi } from "vitest";
import { activeJudge, roomOnly, londonDay } from "./judicial";
it("validates expiry at London midnight including a recorder's final day", () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2027-06-14T22:59:00Z"));
    expect(londonDay()).toBe("2027-06-14");
    expect(activeJudge("ABCDEFGH2345", "2027-06-14")).toBe(true);
    expect(
      activeJudge("ABCDEFGH2345", "2027-06-14", new Date("2027-06-14T23:00Z")),
    ).toBe(false);
    expect(activeJudge("ABCDEFGH2345", null)).toBe(false);
    expect(activeJudge("1234", "2027-06-14")).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
it("allows only internal room fulfilment without a conflicting destination", () => {
  expect(roomOnly({ type: "dine_in" })).toBe(true);
  for (const type of ["collection", "delivery"])
    expect(roomOnly({ type })).toBe(false);
  for (const field of [
    "address_line1",
    "address_line2",
    "postcode",
    "city",
    "delivery_notes",
    "table_number",
    "court_location",
    "jury_room",
    "juror_id",
    "voucher_code",
    "pay_at_counter",
  ])
    expect(roomOnly({ type: "dine_in", [field]: "other" })).toBe(false);
});
