import { describe, expect, it } from "vitest";
import { matchesWeeklySpecial, weeklySpecialAt, WEEKLY_SPECIALS } from "./weekly-specials";

describe("Café 1 weekday merchandising", () => {
  it("uses the London calendar through midnight and summer time", () => {
    expect(weeklySpecialAt(new Date("2026-12-07T12:00:00Z"))?.title).toBe("Pastarivo Day");
    expect(weeklySpecialAt(new Date("2026-07-06T23:30:00Z"))?.day).toBe("Tuesday");
    expect(weeklySpecialAt(new Date("2026-12-12T12:00:00Z"))).toBeNull();
    expect(weeklySpecialAt(new Date("2026-12-13T12:00:00Z"))).toBeNull();
  });
  it("matches legacy and new catalogue categories", () => {
    const [mon,tue,wed,thu,fri] = WEEKLY_SPECIALS;
    expect(matchesWeeklySpecial(mon, "Chef's Specials", "Chicken pasta")).toBe(true);
    expect(matchesWeeklySpecial(mon, "Chef's Specials", "Veg lasagne")).toBe(true);
    expect(matchesWeeklySpecial(mon, "Cold Pasta Pot", "Tuna mayo sweetcorn")).toBe(false);
    expect(matchesWeeklySpecial(tue, "Nusara @ Café 1", "Pad Thai")).toBe(true);
    expect(matchesWeeklySpecial(wed, "Chips", "Keema loaded")).toBe(true);
    expect(matchesWeeklySpecial(wed, "Chips", "Regular")).toBe(false);
    expect(matchesWeeklySpecial(thu, "Chef's Specials", "Chicken Curry and Rice")).toBe(true);
    expect(matchesWeeklySpecial(thu, "Desi Breakfast", "Paratha and Chana (chickpeas)")).toBe(false);
    expect(matchesWeeklySpecial(fri, "Chef's Specials", "Fish & chips")).toBe(true);
    expect(matchesWeeklySpecial(fri, "Chef's Specials", "Chicken pie")).toBe(true);
    expect(matchesWeeklySpecial(fri, "Chef's Specials", "Lasagne")).toBe(false);
  });
  it("does not assign a special at the weekend", () => {
    expect(matchesWeeklySpecial(null, "Chips", "Keema loaded")).toBe(false);
  });
});
