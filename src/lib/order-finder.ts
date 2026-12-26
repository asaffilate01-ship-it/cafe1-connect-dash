import { matchesMenuQuery } from "./menu-discovery";

// A numeric lookup must never select a different, longer ticket by substring.
export function orderMatches(number: number, query: string, fields: (string | null | undefined)[]) {
  const term = query.trim();
  if (!term) return true;
  if (/^#?\d+$/.test(term)) return Number(term.replace("#", "")) === number;
  return matchesMenuQuery({ name: [number, ...fields].join(" ") }, term);
}
