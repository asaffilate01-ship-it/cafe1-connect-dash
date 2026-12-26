// The existing public RPC returns aggregated names. Never guess an ID
// when two dishes have the same name, even if one is filtered out.
export function uniqueFavourites<T extends { id: string; name: string }>(
  names: unknown,
  catalogue: T[],
  eligible: Set<string>,
) {
  if (!Array.isArray(names)) return [];
  return [...new Set(names)]
    .flatMap((name) => {
      const matches = catalogue.filter((dish) => dish.name === name);
      return matches.length === 1 && eligible.has(matches[0].id) ? matches : [];
    })
    .slice(0, 4);
}
