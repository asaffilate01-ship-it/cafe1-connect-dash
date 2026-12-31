// Marketplaces decide final availability for the exact address and time.
// Uber Direct (our courier) cannot establish coverage on Uber Eats.
export const marketplaces = [
  {
    key: "uber",
    storefront: "https://www.ubereats.com/gb/store/benchside-cafe/Rm0y_P3MX3iT_yDd6TFXLQ",
    alias: "Benchside Café",
    label: "Uber Eats",
    domain: "ubereats.com",
    path: /^\/gb\/store\/.+/,
    home: "https://www.ubereats.com/gb",
  },
  {
    key: "justeat",
    storefront: "https://www.just-eat.co.uk/restaurants-benchside-cafe-st-albans/menu",
    alias: null,
    label: "Just Eat",
    domain: "just-eat.co.uk",
    path: /^\/restaurants-.+/,
    home: "https://www.just-eat.co.uk/",
  },
  {
    key: "deliveroo",
    storefront: null,
    alias: null,
    label: "Deliveroo",
    domain: "deliveroo.co.uk",
    path: /^\/menu\/.+/,
    home: "https://deliveroo.co.uk/",
  },
] as const;
type Partner = (typeof marketplaces)[number]["key"];
export type PartnerOption = { label: string; href: string; checked: boolean; listing: boolean };

export function ukPostcode(input: string) {
  const pc = input.replace(/\s+/g, "").toUpperCase();
  return /^(?:[A-Z]{1,2}\d[\dA-Z]?\d[A-Z]{2}|GIR0AA)$/.test(pc)
    ? pc.slice(0, -3) + " " + pc.slice(-3)
    : "";
}

export function listingUrl(key: Partner, raw?: string | null) {
  const market = marketplaces.find((p) => p.key === key);
  if (!market || !raw) return null;
  try {
    const url = new URL(raw);
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      ![market.domain, "www." + market.domain].includes(url.hostname) ||
      !market.path.test(url.pathname)
    )
      return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

export function partnerOptions(
  postcode: string,
  links: Partial<Record<Partner, string | null>>,
  evidence: unknown,
  now = Date.now(),
): PartnerOption[] {
  const pc = ukPostcode(postcode);
  if (!pc) return [];
  return marketplaces
    .flatMap(({ key, label, home }) => {
      const listing = listingUrl(key, links[key]);
      const statuses = new Set<boolean>();
      if (listing && Array.isArray(evidence)) {
        for (const row of evidence) {
          if (
            !row ||
            row.partner !== key ||
            row.listing !== listing ||
            row.postcode !== pc ||
            typeof row.available !== "boolean" ||
            typeof row.checkedAt !== "string"
          )
            continue;
          const age = now - Date.parse(row.checkedAt);
          if (age >= 0 && age < 5 * 60_000) statuses.add(row.available);
        }
      }
      if (statuses.has(false)) return [];
      return [{ label, href: listing ?? home, checked: statuses.has(true), listing: !!listing }];
    })
    .sort((a, b) => Number(b.checked) - Number(a.checked) || Number(b.listing) - Number(a.listing));
}
