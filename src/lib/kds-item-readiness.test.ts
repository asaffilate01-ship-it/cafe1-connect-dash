import { describe, expect, it } from "vitest";
import { kdsItemProgress, kdsRangeLabel } from "./kds-item-readiness";
const checked = "2026-12-09T12:00:00Z";
describe("KDS line readiness", () => {
  it("requires every quantity across the entire order, including drinks", () => {
    const lines = [{ name: "Loaded fries", qty: 2, kds_checked_at: checked }, { name: "Latte", qty: 1 }];
    expect(kdsItemProgress(lines)).toEqual({ total: 3, checked: 2, incomplete: false, ready: false });
    expect(kdsItemProgress(lines.map((line) => ({ ...line, kds_checked_at: checked }))).ready).toBe(true);
  });
  it("does not release empty or incomplete integration tickets", () => {
    expect(kdsItemProgress([]).ready).toBe(false);
    expect(kdsItemProgress([{ name: "Just Eat order — check device", qty: 1, kds_checked_at: checked }]).ready).toBe(false);
  });
  it("keeps confirmed range names and marks unknown items honestly", () => {
    expect(kdsRangeLabel("Chips", "Loaded fries", true)).toBe("Load’d");
    expect(kdsRangeLabel("Chef's Specials", "Lasagne", true)).toBe("Pastarivo");
    expect(kdsRangeLabel("Hot Drinks", "Latte", true)).toBe("Icova");
    expect(kdsRangeLabel("Omelettes", "Desi Omelette", true)).toBe("Tarka Box / Paratique");
    expect(kdsRangeLabel("Nusara @ Café 1", "Noodles", false)).toBe("Nusara");
    expect(kdsRangeLabel("Other items", "Unmapped imported item", false)).toBe("Range unverified");
  });
});
