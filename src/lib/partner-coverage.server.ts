import { listingUrl, partnerOptions, ukPostcode } from "./partner-coverage";

// Optional approved Café 1 coverage feed. Never call a marketplace booking,
// quote or payment endpoint to test an address. No client-controlled host.
export async function outsideOptions(
  input: string,
  settings: { deliveroo_url: string | null; justeat_url: string | null },
) {
  const postcode = ukPostcode(input);
  const links = {
    uber: listingUrl("uber", process.env.CAFE1_UBER_EATS_URL),
    justeat: listingUrl("justeat", settings.justeat_url),
    deliveroo: listingUrl("deliveroo", settings.deliveroo_url),
  };
  const endpoint = process.env.CAFE1_COVERAGE_URL;
  const token = process.env.CAFE1_COVERAGE_TOKEN;
  let evidence: unknown;
  if (postcode && endpoint && token && Object.values(links).some(Boolean)) {
    try {
      const url = new URL(endpoint);
      if (url.protocol === "https:" && !url.username && !url.password) {
        const res = await fetch(url, {
          method: "POST",
          redirect: "error",
          cache: "no-store",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ postcode, links }),
          signal: AbortSignal.timeout(2000),
        });
        if (res.ok) evidence = await res.json();
      }
    } catch {
      /* Outages must leave collection and manual address checks usable. */
    }
  }
  return partnerOptions(postcode, links, evidence);
}
