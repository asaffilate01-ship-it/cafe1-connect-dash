import { describe, expect, it } from "vitest";
import { hasPublicMethod, requiresOrderSetup } from "./menu-intent";

describe("public menu intent", () => {
  it("requires an explicit method and a checked delivery postcode", () => {
    expect(hasPublicMethod(null)).toBe(false);
    const delivery = { mode: "delivery", schedule_mode: "asap", postcode: "AL1 3JU" } as const;
    expect(hasPublicMethod(delivery)).toBe(false);
    expect(hasPublicMethod({ ...delivery, distance_m: -1 })).toBe(false);
    expect(hasPublicMethod({ ...delivery, distance_m: 0 })).toBe(true);
    expect(hasPublicMethod({ ...delivery, distance_m: 0, jury_room: "private" })).toBe(false);
    expect(hasPublicMethod({ mode: "dine_in", schedule_mode: "asap" })).toBe(true);
  });

  it("requires order setup once a browsing customer proceeds with a basket", () => {
    expect(requiresOrderSetup(null, 0)).toBe(false);
    expect(requiresOrderSetup(null, 1)).toBe(true);
    expect(requiresOrderSetup({ mode: "collection", schedule_mode: "asap" }, 1)).toBe(false);
  });
});
