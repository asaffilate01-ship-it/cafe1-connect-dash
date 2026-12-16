import { it, expect } from "vitest";
import { integrations, pricePence, change } from "./site-setup";
it("prevents accidental rounding or exceeding the menu price cap", () => {
  expect(pricePence("5.71")).toBe(571);
  expect(pricePence("6")).toBe(600);
  for (const p of ["-1", "5.719", "5e0", "6.01", "NaN", "0", "600"]) expect(pricePence(p)).toBe(0);
});
it("keeps provider readiness conservative and never returns credentials", () => {
  const data = integrations({
    CAFE1_META_PHONE: "111",
    MEALDECK_STA_META_PHONE: "111",
    CAFE1_META_TOKEN: "never display",
    CAFE1_META_VERSION: "v22.0",
    CAFE1_META_SECRET: "abc",
    CAFE1_META_VERIFY: "x",
    MEALDECK_STA_ENABLED: "true",
    ST_ALBANS_KITCHEN_KEY: "short",
  });
  expect(data.every(([, ok]) => !ok)).toBe(true);
  expect(JSON.stringify(data)).not.toContain("never display");
});
it("requires sign-off and an expected version to publish", () => {
  const spec = {
    action: "publish",
    checked: true,
    id: "00000000-0000-4000-8000-000000000001",
    version: "2026-12-16T10:30:00+00:00",
  };
  expect(change.safeParse(spec).success).toBe(true);
  for (const patch of [{ version: undefined }, { checked: false }, { action: "delete" }])
    expect(change.safeParse({ ...spec, ...patch }).success).toBe(false);
});
import { assetToken, assetPage } from "./site-setup";
it("accepts only Haccora QR tokens, never arbitrary destinations", () => {
  const key = "00000000-0000-4000-8000-000000000001";
  const page = "https://haccora.co.uk/app/assets/" + key;
  expect(assetPage(key)).toBe(page);
  expect(assetToken(page)).toBe(key);
  for (const other of [
    "https://other.invalid/app/assets/" + key,
    "javascript:alert(1)",
    page + "?ref=2",
    page + "/more",
  ])
    expect(assetPage(other)).toBeNull();
});
