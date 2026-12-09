import { CAFE1_RANGES, cafe1RangesForItem } from "./cafe1-ranges";

export type KdsCheckLine = {
  name: string;
  qty: number;
  kds_checked_at?: string | null;
};

/** Known integration placeholder lines are not preparable dishes. */
export function kdsPlaceholder(name: string): boolean {
  return /order\s*[—–-]?\s*check device/i.test(name) ||
    /^(sumup pos sale|deliveroo item|just eat item|uber eats item)$/i.test(name.trim());
}

export function kdsItemProgress(lines: readonly KdsCheckLine[]) {
  const total = lines.reduce((sum, line) => sum + line.qty, 0);
  const checked = lines.reduce(
    (sum, line) => sum + (line.kds_checked_at && !kdsPlaceholder(line.name) ? line.qty : 0),
    0,
  );
  const incomplete = lines.length === 0 || lines.some((line) => kdsPlaceholder(line.name));
  return { total, checked, incomplete, ready: !incomplete && total > 0 && checked === total };
}

/** Explicit category/range names and known catalogue matches only. An
 * ambiguous shared SKU can belong to two ranges, never pretend otherwise. */
export function kdsRangeLabel(category: string, name: string, matched: boolean): string {
  const normalise = (value: string) => value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const key = normalise(category);
  const explicit = CAFE1_RANGES.find(({ label }) => key === normalise(label) || key.startsWith(normalise(label) + " "));
  if (explicit) return explicit.label;
  if (!matched) return "Range unverified";
  return cafe1RangesForItem(category, name)
    .map((id) => CAFE1_RANGES.find((range) => range.id === id)?.label ?? "Range unverified")
    .join(" / ");
}
