import { afterEach, describe, expect, it, vi } from "vitest";
import { listingUrl, partnerOptions, ukPostcode } from "./partner-coverage";
import { outsideOptions } from "./partner-coverage.server";
import { checkDeliveryArea } from "./delivery.server";
import { uniqueFavourites } from "./menu-highlights";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const pc = "AL1 3JU";
const listing = "https://www.just-eat.co.uk/restaurants-sample/menu";
const links = { justeat: listing };
const now = Date.now();
const evidence = {
  partner: "justeat",
  listing,
  postcode: pc,
  available: true,
  checkedAt: new Date(now).toISOString(),
};

describe("postcodes and marketplace availability", () => {
  it("only accepts full postcodes and restaurant links on the correct marketplace", () => {
    expect(ukPostcode(" al1 3ju ")).toBe(pc);
    for (const bad of ["AL1", "", "1 Bricket Road AL1 3JU", "123456"])
      expect(ukPostcode(bad)).toBe("");
    expect(listingUrl("justeat", listing + "?tracking=1#menu")).toBe(listing);
    for (const bad of [
      listing.replace("https", "http"),
      listing.replace(".uk", ".uk.example.com"),
      "https://user@www.just-eat.co.uk/restaurants-test",
      "https://www.just-eat.co.uk/",
      "javascript:alert(1)",
    ])
      expect(listingUrl("justeat", bad)).toBeNull();
    expect(listingUrl("deliveroo", listing)).toBeNull();
  });
  it("prioritises only fresh matching evidence and respects explicit refusals", () => {
    expect(partnerOptions(pc, links, [evidence], now)[0]).toMatchObject({
      label: "Just Eat",
      checked: true,
    });
    for (const override of [
      { partner: "uber" },
      { listing: listing + "2" },
      { postcode: "AL1 2XX" },
      { available: "true" },
      { checkedAt: "yesterday" },
      { checkedAt: new Date(now - 300000).toISOString() },
      { checkedAt: new Date(now + 1).toISOString() },
    ])
      expect(
        partnerOptions(pc, links, [{ ...evidence, ...override }], now).some((p) => p.checked),
      ).toBe(false);
    expect(
      partnerOptions(pc, links, [evidence, { ...evidence, available: false }], now).map(
        (p) => p.label,
      ),
    ).toEqual(["Uber Eats", "Deliveroo"]);
    expect(partnerOptions(pc, {}, [evidence], now).some((p) => p.checked)).toBe(false);
  });
  it("shares only the normalised postcode and listing URLs when explicitly enabled and tolerates outages", async () => {
    const mock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Response.json([evidence]));
    vi.stubGlobal("fetch", mock);
    vi.stubEnv("CAFE1_COVERAGE_URL", "https://coverage.invalid/check");
    vi.stubEnv("CAFE1_COVERAGE_TOKEN", "");
    vi.stubEnv("CAFE1_UBER_EATS_URL", "");
    const settings = { justeat_url: listing, deliveroo_url: null };
    await outsideOptions(pc, settings);
    expect(mock).not.toHaveBeenCalled();
    vi.stubEnv("CAFE1_COVERAGE_TOKEN", "synthetic");
    expect((await outsideOptions("al13ju", settings)).every((p) => !p.checked)).toBe(true);
    expect(JSON.parse(mock.mock.calls[0][1].body)).toEqual({
      postcode: pc,
      links: { uber: null, justeat: listing, deliveroo: null },
    });
    expect((await outsideOptions(pc, settings))[0].checked).toBe(true);
  });
  it("distinguishes a failed lookup from out of range and respects the active radius on retry", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "synthetic");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "synthetic");
    const locate = (lat: number) =>
      Response.json({ status: "OK", results: [{ geometry: { location: { lat, lng: 0 } } }] });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(locate(51))
      .mockRejectedValueOnce(Error("timeout"))
      .mockResolvedValueOnce(locate(51.005));
    vi.stubGlobal("fetch", fetchMock);
    const settings = {
      delivery_origin_postcode: "AL1 1AA",
      delivery_radius_m: 420,
      delivery_open_time: "09:00",
      delivery_close_time: "16:00",
    };
    const check = () => checkDeliveryArea("AL1 2BB", settings);
    const failure = await check();
    expect(failure.ok).toBe(false);
    expect(failure.distance_m).toBeUndefined();
    expect(await check()).toMatchObject({ ok: false, distance_m: 556, radius_m: 420 });
    expect(
      await checkDeliveryArea("AL1 2BB", { ...settings, delivery_radius_m: 650 }),
    ).toMatchObject({ ok: true, fulfilled_by: "own_driver" });
    expect(
      await checkDeliveryArea("AL1 2BB", {
        ...settings,
        uber_direct_enabled: true,
        uber_direct_max_radius_m: 600,
      }),
    ).toMatchObject({ ok: true, fulfilled_by: "uber_direct" });
  });
  it("never accepts a partial geocode as postcode coverage", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "synthetic");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "synthetic");
    const response = () =>
      Response.json({
        status: "OK",
        results: [{ partial_match: true, geometry: { location: { lat: 51, lng: 0 } } }],
      });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response()),
    );
    const result = await checkDeliveryArea("AL2 1YY", {
      delivery_origin_postcode: "AL2 1ZZ",
      delivery_radius_m: 805,
      delivery_open_time: "09:00",
      delivery_close_time: "16:00",
    });
    expect(result.ok).toBe(false);
    expect(result.distance_m).toBeUndefined();
  });
  it("omits ambiguous, unavailable and filtered favourites", () => {
    const items = [
      { id: "1", name: "Roll" },
      { id: "2", name: "Roll" },
      { id: "3", name: "Tea" },
      { id: "4", name: "Soup" },
    ];
    expect(
      uniqueFavourites(["Roll", "Tea", "Soup", "Toast", "Tea"], items, new Set(["1", "3"])),
    ).toEqual([items[2]]);
    expect(uniqueFavourites(null, items, new Set(["3"]))).toEqual([]);
  });
});
